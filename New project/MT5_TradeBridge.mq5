#property strict
#property version   "1.00"
#property description "Sends closed MT5 trades to the Trade Journal server."

input string IngestUrl = "http://127.0.0.1:3000/api/bridge/ingest-trade";
input int RequestTimeoutMs = 3000;
input bool UseFixedInvestedAmount = true;
input double FixedInvestedAmount = 100.0;
input int BackfillIntervalSeconds = 10;
input int HistoryLookbackDays = 3;

ulong g_lastProcessedDeal = 0;

string DateOnly(datetime t)
{
   MqlDateTime dt;
   TimeToStruct(t, dt);
   return StringFormat("%04d-%02d-%02d", dt.year, dt.mon, dt.day);
}

string EscapeJson(string s)
{
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   return s;
}

double CalcInvested(string symbol, double volume, double price)
{
   double contract_size = 0.0;
   if(!SymbolInfoDouble(symbol, SYMBOL_TRADE_CONTRACT_SIZE, contract_size))
      contract_size = 1.0;
   return volume * contract_size * price;
}

bool GetPositionEntryAndStops(ulong position_id, double &entry_price, double &sl_price, double &tp_price)
{
   entry_price = 0.0;
   sl_price = 0.0;
   tp_price = 0.0;
   datetime first_open_time = 0;

   int total = (int)HistoryDealsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0 || !HistoryDealSelect(ticket))
         continue;

      if((ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID) != position_id)
         continue;

      long entry = (long)HistoryDealGetInteger(ticket, DEAL_ENTRY);
      if(entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT)
      {
         datetime t = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
         if(first_open_time == 0 || t < first_open_time)
         {
            first_open_time = t;
            entry_price = HistoryDealGetDouble(ticket, DEAL_PRICE);
            sl_price = HistoryDealGetDouble(ticket, DEAL_SL);
            tp_price = HistoryDealGetDouble(ticket, DEAL_TP);
         }
      }
   }
   return (entry_price > 0.0);
}

string SideFromPosition(ulong position_id, long close_deal_type)
{
   datetime first_open_time = 0;
   string side = "";
   int total = (int)HistoryDealsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0 || !HistoryDealSelect(ticket))
         continue;

      if((ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID) != position_id)
         continue;

      long entry = (long)HistoryDealGetInteger(ticket, DEAL_ENTRY);
      long deal_type = (long)HistoryDealGetInteger(ticket, DEAL_TYPE);
      if(entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT)
      {
         datetime t = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
         if(first_open_time == 0 || t < first_open_time)
         {
            first_open_time = t;
            side = (deal_type == DEAL_TYPE_BUY) ? "Long" : "Short";
         }
      }
   }

   if(side != "")
      return side;

   // Fallback: close SELL usually closes Long, close BUY usually closes Short.
   if(close_deal_type == DEAL_TYPE_SELL)
      return "Long";
   if(close_deal_type == DEAL_TYPE_BUY)
      return "Short";
   return "Long";
}

bool SendDealEvent(ulong deal_ticket)
{
   if(!HistoryDealSelect(deal_ticket))
      return false;

   long entry = (long)HistoryDealGetInteger(deal_ticket, DEAL_ENTRY);
   long deal_type = (long)HistoryDealGetInteger(deal_ticket, DEAL_TYPE);
   string symbol = HistoryDealGetString(deal_ticket, DEAL_SYMBOL);
   ulong position_id = (ulong)HistoryDealGetInteger(deal_ticket, DEAL_POSITION_ID);
   datetime deal_time = (datetime)HistoryDealGetInteger(deal_ticket, DEAL_TIME);
   double volume = HistoryDealGetDouble(deal_ticket, DEAL_VOLUME);
   double price = HistoryDealGetDouble(deal_ticket, DEAL_PRICE);
   double profit = HistoryDealGetDouble(deal_ticket, DEAL_PROFIT);
   double swap = HistoryDealGetDouble(deal_ticket, DEAL_SWAP);
   double commission = HistoryDealGetDouble(deal_ticket, DEAL_COMMISSION);

   string kind = "trade";
   double net_pnl = profit + swap + commission;
   double invested = 0.0;
   string side = "Cash";

   bool is_trade_close = (entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY) &&
                         (deal_type == DEAL_TYPE_BUY || deal_type == DEAL_TYPE_SELL);
   bool is_deposit = (deal_type == DEAL_TYPE_BALANCE || deal_type == DEAL_TYPE_CREDIT);

   if(is_trade_close)
   {
      kind = "trade";
      invested = UseFixedInvestedAmount ? FixedInvestedAmount : CalcInvested(symbol, volume, price);
      side = SideFromPosition(position_id, deal_type);
   }
   else if(is_deposit)
   {
      kind = (net_pnl >= 0.0) ? "deposit" : "withdrawal";
      symbol = "DEPOSIT";
      invested = 0.0;
      side = "Cash";
   }
   else
   {
      return false;
   }

   double risk_value = -1.0;
   double reward_value = -1.0;
   if(kind == "trade")
   {
      double entry_price = 0.0;
      double sl_price = 0.0;
      double tp_price = 0.0;

      if(!GetPositionEntryAndStops(position_id, entry_price, sl_price, tp_price))
      {
         entry_price = price;
         sl_price = HistoryDealGetDouble(deal_ticket, DEAL_SL);
         tp_price = HistoryDealGetDouble(deal_ticket, DEAL_TP);
      }

      if(entry_price > 0.0 && sl_price > 0.0)
         risk_value = MathAbs(entry_price - sl_price);
      if(entry_price > 0.0 && tp_price > 0.0)
         reward_value = MathAbs(tp_price - entry_price);
   }

   string risk_json = (risk_value > 0.0) ? DoubleToString(risk_value, 6) : "null";
   string reward_json = (reward_value > 0.0) ? DoubleToString(reward_value, 6) : "null";

   string date_str = DateOnly(deal_time);

   string source_id = StringFormat("deal-%I64u", deal_ticket);
   string payload = "{\"sourceId\":\"" + source_id +
      "\",\"kind\":\"" + kind +
      "\",\"date\":\"" + date_str +
      "\",\"symbol\":\"" + EscapeJson(symbol) +
      "\",\"side\":\"" + side +
      "\",\"invested\":" + DoubleToString(invested, 2) +
      ",\"pnl\":" + DoubleToString(net_pnl, 2) +
      ",\"risk\":" + risk_json +
      ",\"reward\":" + reward_json + "}";

   uchar post_data[];
   StringToCharArray(payload, post_data, 0, -1, CP_UTF8);
   int size = ArraySize(post_data);
   if(size > 0 && post_data[size - 1] == 0)
      ArrayResize(post_data, size - 1);

   uchar result[];
   string result_headers;
   string headers = "Content-Type: application/json\r\n";
   int status = WebRequest("POST", IngestUrl, headers, RequestTimeoutMs, post_data, result, result_headers);

   if(status == -1)
   {
      Print("TradeBridge WebRequest failed. Error=", GetLastError(), ". Check allowed URL + local server.");
      return false;
   }

   Print("TradeBridge sent deal ", deal_ticket, " status=", status);
   return (status >= 200 && status < 300);
}

void BackfillClosedDeals()
{
   datetime from_time = TimeCurrent() - (HistoryLookbackDays * 86400);
   datetime to_time = TimeCurrent();
   if(!HistorySelect(from_time, to_time))
      return;

   int total = (int)HistoryDealsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong deal_ticket = HistoryDealGetTicket(i);
      if(deal_ticket == 0)
         continue;
      if(deal_ticket <= g_lastProcessedDeal)
         continue;

      if(SendDealEvent(deal_ticket))
      {
         if(deal_ticket > g_lastProcessedDeal)
            g_lastProcessedDeal = deal_ticket;
      }
   }
}

int OnInit()
{
   Print("TradeBridge active. Ingest URL: ", IngestUrl);
   if(BackfillIntervalSeconds >= 1)
      EventSetTimer(BackfillIntervalSeconds);
   BackfillClosedDeals();
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   BackfillClosedDeals();
}

void OnTradeTransaction(
   const MqlTradeTransaction &trans,
   const MqlTradeRequest &request,
   const MqlTradeResult &result
)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      ulong deal_ticket = (ulong)trans.deal;
      if(SendDealEvent(deal_ticket))
      {
         if(deal_ticket > g_lastProcessedDeal)
            g_lastProcessedDeal = deal_ticket;
      }
   }
}
