// Demo-only multi-symbol scalping EA.
// Attach one instance per symbol. Live accounts are deliberately rejected.
#property strict
#property version   "1.00"
#property description "Conservative demo-only M5 trend/pullback scalper."

#include <Trade/Trade.mqh>

input ulong  InpMagicNumber               = 26061701;
input double InpRiskPerTradePct           = 0.25;
input double InpMaxDailyLossPct           = 2.0;
input double InpMaxAccountDrawdownPct     = 5.0;
input int    InpMaxTradesPerSymbolPerDay  = 12;
input int    InpMaxConcurrentPositions    = 3;
input double InpMaxSpreadToATR            = 0.10;
input int    InpFastEMAPeriod             = 9;
input int    InpSlowEMAPeriod             = 21;
input int    InpTrendEMAPeriod            = 50;
input int    InpRSIPeriod                 = 14;
input int    InpATRPeriod                 = 14;
input double InpStopATR                   = 1.5;
input double InpTargetATR                 = 1.8;
input double InpBreakEvenAfterATR         = 1.0;
input double InpTrailAfterATR             = 1.5;
input double InpTrailDistanceATR          = 1.0;
input int    InpMaxBarsInTrade            = 12;
input int    InpDeviationPoints           = 20;

CTrade g_trade;
int g_fastHandle = INVALID_HANDLE;
int g_slowHandle = INVALID_HANDLE;
int g_trendHandle = INVALID_HANDLE;
int g_rsiHandle = INVALID_HANDLE;
int g_atrHandle = INVALID_HANDLE;
datetime g_lastBar = 0;
string g_dailyEquityKey;
string g_dailyLockedKey;
string g_accountLockedKey;
string g_peakEquityKey;
string g_tradeCountKey;
string g_stateDate;

string DateStamp()
{
   MqlDateTime now;
   TimeToStruct(TimeCurrent(), now);
   return StringFormat("%04d%02d%02d", now.year, now.mon, now.day);
}

string AccountKey(const string suffix)
{
   return StringFormat("SafeScalp.%I64d.%s", AccountInfoInteger(ACCOUNT_LOGIN), suffix);
}

void RefreshRiskKeys()
{
   string today = DateStamp();
   if(today == g_stateDate)
      return;

   g_stateDate = today;
   g_dailyEquityKey = AccountKey("DAY." + today);
   g_dailyLockedKey = AccountKey("LOCK." + today);
   g_tradeCountKey = StringFormat("SafeScalp.%I64d.%s.%I64u.%s",
                                  AccountInfoInteger(ACCOUNT_LOGIN),
                                  _Symbol, InpMagicNumber, today);
   if(!GlobalVariableCheck(g_dailyEquityKey))
      GlobalVariableSet(g_dailyEquityKey, AccountInfoDouble(ACCOUNT_EQUITY));
   if(!GlobalVariableCheck(g_dailyLockedKey))
      GlobalVariableSet(g_dailyLockedKey, 0.0);
   if(!GlobalVariableCheck(g_tradeCountKey))
      GlobalVariableSet(g_tradeCountKey, 0.0);
}

bool ReadIndicator(const int handle, const int shift, double &value)
{
   double buffer[1];
   if(handle == INVALID_HANDLE || CopyBuffer(handle, 0, shift, 1, buffer) != 1)
      return false;
   value = buffer[0];
   return MathIsValidNumber(value);
}

bool IsNewBar()
{
   datetime current = iTime(_Symbol, PERIOD_M5, 0);
   if(current <= 0 || current == g_lastBar)
      return false;
   g_lastBar = current;
   return true;
}

bool HasAnySymbolPosition()
{
   for(int index = PositionsTotal() - 1; index >= 0; --index)
   {
      ulong ticket = PositionGetTicket(index);
      if(ticket > 0 && PositionGetString(POSITION_SYMBOL) == _Symbol)
         return true;
   }
   return false;
}

int CountOurOpenPositions()
{
   int count = 0;
   for(int index = PositionsTotal() - 1; index >= 0; --index)
   {
      ulong ticket = PositionGetTicket(index);
      if(ticket > 0 &&
         (ulong)PositionGetInteger(POSITION_MAGIC) == InpMagicNumber)
         ++count;
   }
   return count;
}

bool SelectOurPosition()
{
   if(!PositionSelect(_Symbol))
      return false;
   return (ulong)PositionGetInteger(POSITION_MAGIC) == InpMagicNumber;
}

int VolumeDigits(const double step)
{
   for(int digits = 0; digits <= 8; ++digits)
   {
      if(MathAbs(step * MathPow(10.0, digits) -
                 MathRound(step * MathPow(10.0, digits))) < 1e-8)
         return digits;
   }
   return 8;
}

double NormalizeVolumeDown(const double requested)
{
   double minimum = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maximum = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double step = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(step <= 0 || minimum <= 0 || maximum < minimum)
      return 0;

   double volume = MathMin(requested, maximum);
   volume = MathFloor((volume + 1e-12) / step) * step;
   volume = NormalizeDouble(volume, VolumeDigits(step));
   if(volume < minimum)
      return 0;
   return volume;
}

bool DailyRiskAllowed()
{
   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   if(equity <= 0)
      return false;

   double peak = GlobalVariableGet(g_peakEquityKey);
   if(equity > peak)
   {
      peak = equity;
      GlobalVariableSet(g_peakEquityKey, peak);
   }
   if(equity <= peak * (1.0 - InpMaxAccountDrawdownPct / 100.0))
   {
      GlobalVariableSet(g_accountLockedKey, 1.0);
      Print("SafeScalp: account drawdown limit reached; entries locked.");
   }

   double dayStart = GlobalVariableGet(g_dailyEquityKey);
   if(dayStart > 0 &&
      equity <= dayStart * (1.0 - InpMaxDailyLossPct / 100.0))
   {
      GlobalVariableSet(g_dailyLockedKey, 1.0);
      Print("SafeScalp: daily loss limit reached; entries locked.");
   }
   return GlobalVariableGet(g_dailyLockedKey) < 0.5 &&
          GlobalVariableGet(g_accountLockedKey) < 0.5;
}

double CalculateVolume(const ENUM_ORDER_TYPE orderType,
                       const double entryPrice,
                       const double stopPrice)
{
   double riskMoney = AccountInfoDouble(ACCOUNT_EQUITY) *
                      InpRiskPerTradePct / 100.0 * 0.90;
   double oneLotResult = 0;
   if(riskMoney <= 0 ||
      !OrderCalcProfit(orderType, _Symbol, 1.0, entryPrice, stopPrice, oneLotResult))
      return 0;

   double lossPerLot = MathAbs(oneLotResult);
   if(lossPerLot <= 0)
      return 0;

   double volume = NormalizeVolumeDown(riskMoney / lossPerLot);
   if(volume <= 0)
      return 0;

   double estimatedLoss = 0;
   if(!OrderCalcProfit(orderType, _Symbol, volume, entryPrice, stopPrice, estimatedLoss) ||
      MathAbs(estimatedLoss) > riskMoney * 1.01)
      return 0;
   return volume;
}

bool SpreadAllowed(const double atr, const MqlTick &tick)
{
   if(atr <= 0 || tick.ask <= tick.bid || InpMaxSpreadToATR <= 0)
      return false;
   return (tick.ask - tick.bid) <= atr * InpMaxSpreadToATR;
}

bool TradeCountAllowed()
{
   return GlobalVariableGet(g_tradeCountKey) < InpMaxTradesPerSymbolPerDay;
}

bool OpenTrade(const bool isBuy, const double atr, const MqlTick &tick)
{
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   long stopsLevel = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   if(point <= 0 || atr <= 0)
      return false;

   double entry = isBuy ? tick.ask : tick.bid;
   double stopDistance = MathMax(atr * InpStopATR, (stopsLevel + 2) * point);
   double targetDistance = MathMax(atr * InpTargetATR, (stopsLevel + 2) * point);
   double stop = isBuy ? entry - stopDistance : entry + stopDistance;
   double target = isBuy ? entry + targetDistance : entry - targetDistance;
   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   stop = NormalizeDouble(stop, digits);
   target = NormalizeDouble(target, digits);

   ENUM_ORDER_TYPE orderType = isBuy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double volume = CalculateVolume(orderType, entry, stop);
   if(volume <= 0)
   {
      Print("SafeScalp: trade skipped; minimum lot exceeds risk budget or sizing failed.");
      return false;
   }

   bool sent = isBuy
      ? g_trade.Buy(volume, _Symbol, 0.0, stop, target, "SafeScalp demo")
      : g_trade.Sell(volume, _Symbol, 0.0, stop, target, "SafeScalp demo");
   if(!sent || (g_trade.ResultRetcode() != TRADE_RETCODE_DONE &&
                g_trade.ResultRetcode() != TRADE_RETCODE_PLACED))
   {
      PrintFormat("SafeScalp: order rejected (%u): %s",
                  g_trade.ResultRetcode(), g_trade.ResultRetcodeDescription());
      return false;
   }
   return true;
}

void ManageOurPosition(const double atr, const MqlTick &tick)
{
   if(!SelectOurPosition() || atr <= 0)
      return;

   ENUM_POSITION_TYPE type = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
   double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
   double currentSL = PositionGetDouble(POSITION_SL);
   double currentTP = PositionGetDouble(POSITION_TP);
   datetime openTime = (datetime)PositionGetInteger(POSITION_TIME);
   int barsHeld = iBarShift(_Symbol, PERIOD_M5, openTime, false);

   if(barsHeld >= InpMaxBarsInTrade)
   {
      if(!g_trade.PositionClose(_Symbol))
         PrintFormat("SafeScalp: timed exit failed (%u): %s",
                     g_trade.ResultRetcode(), g_trade.ResultRetcodeDescription());
      return;
   }

   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   long stopsLevel = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   double minimumDistance = (stopsLevel + 2) * point;
   double nextSL = currentSL;
   bool modify = false;

   if(type == POSITION_TYPE_BUY)
   {
      double gain = tick.bid - openPrice;
      if(gain >= atr * InpBreakEvenAfterATR &&
         (currentSL == 0 || currentSL < openPrice))
      {
         nextSL = openPrice;
         modify = true;
      }
      if(gain >= atr * InpTrailAfterATR)
      {
         double trailing = tick.bid - atr * InpTrailDistanceATR;
         if(trailing <= tick.bid - minimumDistance &&
            (nextSL == 0 || trailing > nextSL))
         {
            nextSL = trailing;
            modify = true;
         }
      }
   }
   else
   {
      double gain = openPrice - tick.ask;
      if(gain >= atr * InpBreakEvenAfterATR &&
         (currentSL == 0 || currentSL > openPrice))
      {
         nextSL = openPrice;
         modify = true;
      }
      if(gain >= atr * InpTrailAfterATR)
      {
         double trailing = tick.ask + atr * InpTrailDistanceATR;
         if(trailing >= tick.ask + minimumDistance &&
            (nextSL == 0 || trailing < nextSL))
         {
            nextSL = trailing;
            modify = true;
         }
      }
   }

   if(modify)
   {
      int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
      nextSL = NormalizeDouble(nextSL, digits);
      if(!g_trade.PositionModify(_Symbol, nextSL, currentTP))
         PrintFormat("SafeScalp: stop update failed (%u): %s",
                     g_trade.ResultRetcode(), g_trade.ResultRetcodeDescription());
   }
}

int OnInit()
{
   if((ENUM_ACCOUNT_TRADE_MODE)AccountInfoInteger(ACCOUNT_TRADE_MODE) !=
      ACCOUNT_TRADE_MODE_DEMO)
   {
      Print("SafeScalp refuses to run: connect MT5 to a DEMO account.");
      return INIT_FAILED;
   }
   if(InpRiskPerTradePct <= 0 || InpRiskPerTradePct > 0.5 ||
      InpMaxDailyLossPct <= 0 || InpMaxDailyLossPct > 2.0 ||
      InpMaxAccountDrawdownPct <= 0 || InpMaxAccountDrawdownPct > 5.0 ||
      InpMaxTradesPerSymbolPerDay < 1 || InpMaxConcurrentPositions < 1 ||
      InpMaxConcurrentPositions > 3 ||
      InpFastEMAPeriod < 2 || InpSlowEMAPeriod <= InpFastEMAPeriod ||
      InpTrendEMAPeriod < 2 || InpRSIPeriod < 2 || InpATRPeriod < 2 ||
      InpStopATR <= 0 || InpTargetATR <= 0 || InpMaxBarsInTrade < 1)
   {
      Print("SafeScalp: invalid or unsafe input settings.");
      return INIT_PARAMETERS_INCORRECT;
   }

   g_accountLockedKey = AccountKey("ACCOUNT_LOCK");
   g_peakEquityKey = AccountKey("PEAK");
   g_stateDate = "";
   RefreshRiskKeys();

   if(!GlobalVariableCheck(g_peakEquityKey))
      GlobalVariableSet(g_peakEquityKey, AccountInfoDouble(ACCOUNT_EQUITY));
   if(!GlobalVariableCheck(g_accountLockedKey))
      GlobalVariableSet(g_accountLockedKey, 0.0);

   g_fastHandle = iMA(_Symbol, PERIOD_M5, InpFastEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_slowHandle = iMA(_Symbol, PERIOD_M5, InpSlowEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_trendHandle = iMA(_Symbol, PERIOD_M15, InpTrendEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_rsiHandle = iRSI(_Symbol, PERIOD_M5, InpRSIPeriod, PRICE_CLOSE);
   g_atrHandle = iATR(_Symbol, PERIOD_M5, InpATRPeriod);
   if(g_fastHandle == INVALID_HANDLE || g_slowHandle == INVALID_HANDLE ||
      g_trendHandle == INVALID_HANDLE || g_rsiHandle == INVALID_HANDLE ||
      g_atrHandle == INVALID_HANDLE)
   {
      Print("SafeScalp: indicator initialization failed.");
      return INIT_FAILED;
   }

   g_trade.SetExpertMagicNumber(InpMagicNumber);
   g_trade.SetDeviationInPoints(InpDeviationPoints);
   g_trade.SetTypeFillingBySymbol(_Symbol);
   g_lastBar = iTime(_Symbol, PERIOD_M5, 0);
   PrintFormat("SafeScalp demo-only EA ready on %s. Attach one instance per symbol.", _Symbol);
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   if(g_fastHandle != INVALID_HANDLE) IndicatorRelease(g_fastHandle);
   if(g_slowHandle != INVALID_HANDLE) IndicatorRelease(g_slowHandle);
   if(g_trendHandle != INVALID_HANDLE) IndicatorRelease(g_trendHandle);
   if(g_rsiHandle != INVALID_HANDLE) IndicatorRelease(g_rsiHandle);
   if(g_atrHandle != INVALID_HANDLE) IndicatorRelease(g_atrHandle);
}

void OnTick()
{
   if(!TerminalInfoInteger(TERMINAL_CONNECTED) ||
      !AccountInfoInteger(ACCOUNT_TRADE_ALLOWED) ||
      !MQLInfoInteger(MQL_TRADE_ALLOWED))
      return;

   RefreshRiskKeys();
   if(!DailyRiskAllowed())
   {
      if(SelectOurPosition() && !g_trade.PositionClose(_Symbol))
         PrintFormat("SafeScalp: risk-lock close failed (%u): %s",
                     g_trade.ResultRetcode(), g_trade.ResultRetcodeDescription());
      return;
   }

   double atr = 0;
   if(!ReadIndicator(g_atrHandle, 1, atr))
      return;

   MqlTick tick;
   if(!SymbolInfoTick(_Symbol, tick))
      return;

   ManageOurPosition(atr, tick);
   if(!IsNewBar())
      return;

   double fast1 = 0, slow1 = 0, trend1 = 0, rsi1 = 0, rsi2 = 0;
   if(!ReadIndicator(g_fastHandle, 1, fast1) ||
      !ReadIndicator(g_slowHandle, 1, slow1) ||
      !ReadIndicator(g_trendHandle, 1, trend1) ||
      !ReadIndicator(g_rsiHandle, 1, rsi1) ||
      !ReadIndicator(g_rsiHandle, 2, rsi2))
      return;

   double trendClose = iClose(_Symbol, PERIOD_M15, 1);
   if(trendClose <= 0)
      return;

   bool buySignal = fast1 > slow1 && trendClose > trend1 &&
                    rsi2 < 50.0 && rsi1 >= 50.0;
   bool sellSignal = fast1 < slow1 && trendClose < trend1 &&
                     rsi2 > 50.0 && rsi1 <= 50.0;

   if(HasAnySymbolPosition())
   {
      if(SelectOurPosition())
      {
         ENUM_POSITION_TYPE type =
            (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
         bool oppositeSignal =
            (type == POSITION_TYPE_BUY && sellSignal) ||
            (type == POSITION_TYPE_SELL && buySignal);
         if(oppositeSignal && !g_trade.PositionClose(_Symbol))
            PrintFormat("SafeScalp: opposite-signal exit failed (%u): %s",
                        g_trade.ResultRetcode(), g_trade.ResultRetcodeDescription());
      }
      return;
   }

   if(CountOurOpenPositions() >= InpMaxConcurrentPositions ||
      !TradeCountAllowed() ||
      !SpreadAllowed(atr, tick))
      return;

   if(buySignal)
      OpenTrade(true, atr, tick);
   else if(sellSignal)
      OpenTrade(false, atr, tick);
}

void OnTradeTransaction(const MqlTradeTransaction &transaction,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(transaction.type != TRADE_TRANSACTION_DEAL_ADD || transaction.deal == 0)
      return;
   if(!HistoryDealSelect(transaction.deal))
      return;
   if(HistoryDealGetString(transaction.deal, DEAL_SYMBOL) != _Symbol ||
      (ulong)HistoryDealGetInteger(transaction.deal, DEAL_MAGIC) != InpMagicNumber)
      return;

   ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(transaction.deal, DEAL_ENTRY);
   if(entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT)
   {
      double count = GlobalVariableGet(g_tradeCountKey);
      GlobalVariableSet(g_tradeCountKey, count + 1.0);
   }
}
