
const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_CHAT_ID;

const bot = new TelegramBot(token, { polling: true });
const app = express();

app.use(express.json());

app.get("/", (req, res) => {
  res.send("🔥 AL AJA PUBG UC SELLER BOT ONLINE");
});

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id,
    "🔥 WELCOME TO AL AJA PUBG UC SELLER\n\n💎 Select your UC package:",
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: "💎 BUY UC", callback_data: "buy_uc" }]
        ]
      }
    }
  );
});

bot.on("callback_query", async (query) => {
  if (query.data === "buy_uc") {
    await bot.sendMessage(query.message.chat.id,
      "💎 SELECT YOUR UC PACKAGE:",
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: "60 UC - 200 ETB", callback_data: "uc_60" }],
            [{ text: "325 UC - 900 ETB", callback_data: "uc_325" }],
            [{ text: "660 UC - 1750 ETB", callback_data: "uc_660" }]
          ]
        }
      }
    );
  }

  await bot.answerCallbackQuery(query.id);
});

app.listen(process.env.PORT || 3000);
