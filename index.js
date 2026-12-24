
const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = String(process.env.ADMIN_CHAT_ID || "");

if (!token || !ADMIN_ID) {
  throw new Error("BOT_TOKEN and ADMIN_CHAT_ID are required!");
}

const bot = new TelegramBot(token, { polling: true });
const app = express();

app.get("/", (req, res) => {
  res.send("🔥 ALE TOP UP BOT IS RUNNING!");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on " + PORT));

// UC PACKAGES
const packages = {
  "60": { uc: "60 UC", price: 200 },
  "325": { uc: "325 UC", price: 900 },
  "660": { uc: "660 UC", price: 1800 },
  "1800": { uc: "1800 UC", price: 4350 },
  "3850": { uc: "3850 UC", price: 8550 },
  "8100": { uc: "8100 UC", price: 17050 }
};

const paymentMethods = {
  cbe: {
    name: "CBE",
    details: "Account: 1000670104994\nName: MELAKU MESAY"
  },
  telebirr: {
    name: "Telebirr",
    details: "Phone: 0907981883\nName: MASAMO"
  }
};

// Temporary order storage
const users = new Map();
const orders = new Map();

let orderCounter = 1000;

function mainMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "💎 BUY UC", callback_data: "buy_uc" }]
      ]
    }
  };
}

function packageMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "60 UC - 200 ETB", callback_data: "pkg_60" }],
        [{ text: "325 UC - 900 ETB", callback_data: "pkg_325" }],
        [{ text: "660 UC - 1800 ETB", callback_data: "pkg_660" }],
        [{ text: "1800 UC - 4350 ETB", callback_data: "pkg_1800" }],
        [{ text: "3850 UC - 8550 ETB", callback_data: "pkg_3850" }],
        [{ text: "8100 UC - 17050 ETB", callback_data: "pkg_8100" }]
      ]
    }
  };
}

function paymentMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "🏦 CBE", callback_data: "pay_cbe" }],
        [{ text: "📱 Telebirr", callback_data: "pay_telebirr" }]
      ]
    }
  };
}

// START COMMAND
bot.onText(/\/start/, (msg) => {
  const id = msg.chat.id;
  users.delete(id);

  bot.sendMessage(
    id,
    "🔥 WELCOME TO ALE TOP UP!\n\n" +
    "🎮 PUBG MOBILE UC SELLER\n" +
    "💎 Fast & Reliable Service\n\n" +
    "Select an option:",
    mainMenu()
  );
});

// CANCEL COMMAND
bot.onText(/\/cancel/, (msg) => {
  users.delete(msg.chat.id);
  bot.sendMessage(msg.chat.id, "❌ Order cancelled.", mainMenu());
});

// CALLBACK QUERIES
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;
  const userId = query.from.id;

  try {
    await bot.answerCallbackQuery(query.id);

    // BUY UC
    if (data === "buy_uc") {
      bot.sendMessage(
        chatId,
        "💎 SELECT UC PACKAGE:",
        packageMenu()
      );
      return;
    }

    // SELECT PACKAGE
    if (data.startsWith("pkg_")) {
      const key = data.replace("pkg_", "");
      const selected = packages[key];

      if (!selected) return;

      users.set(chatId, {
        package: selected,
        step: "player_id"
      });

      bot.sendMessage(
        chatId,
        "🎮 Enter your PUBG Mobile Player ID:"
      );
      return;
    }

    // PAYMENT METHOD
    if (data.startsWith("pay_")) {
      const user = users.get(chatId);
      if (!user || user.step !== "payment") return;

      const method = data.replace("pay_", "");
      const payment = paymentMethods[method];

      if (!payment) return;

      user.payment = payment;
      user.step = "screenshot";
      users.set(chatId, user);

      bot.sendMessage(
        chatId,
        "💳 PAYMENT DETAILS\n\n" +
        "Method: " + payment.name + "\n" +
        payment.details + "\n\n" +
        "Amount: " + user.package.price + " ETB\n\n" +
        "📸 After payment, send your payment screenshot here."
      );
      return;
    }

    // ADMIN ACTIONS
    if (data.startsWith("admin_")) {
      if (String(userId) !== ADMIN_ID) {
        return;
      }

      const parts = data.split("_");
      const action = parts[1];
      const orderId = parts[2];
      const order = orders.get(orderId);

      if (!order) {
        bot.sendMessage(chatId, "Order not found.");
        return;
      }

      if (action === "approve") {
        if (order.status !== "pending") return;

        order.status = "approved";

        await bot.sendMessage(
          order.userId,
          "✅ PAYMENT APPROVED!\n\n" +
          "Order: #" + orderId + "\n" +
          "Package: " + order.package.uc + "\n\n" +
          "Your UC order is being processed."
        );

        bot.sendMessage(
          chatId,
          "✅ Payment approved for order #" + orderId,
          {
            reply_markup: {
              inline_keyboard: [[
                {
                  text: "📦 MARK AS DELIVERED",
                  callback_data: "admin_delivered_" + orderId
                }
              ]]
            }
          }
        );
        return;
      }

      if (action === "reject") {
        if (order.status !== "pending") return;

        order.status = "rejected";

        await bot.sendMessage(
          order.userId,
          "❌ PAYMENT REJECTED\n\n" +
          "Order: #" + orderId + "\n" +
          "Please contact the administrator."
        );

        bot.sendMessage(chatId, "❌ Order #" + orderId + " rejected.");
        return;
      }

      if (action === "delivered") {
        if (order.status !== "approved") return;

        order.status = "delivered";

        await bot.sendMessage(
          order.userId,
          "🎉 UC DELIVERY COMPLETED!\n\n" +
          "Order: #" + orderId + "\n" +
          "Package: " + order.package.uc + "\n\n" +
          "Thank you for choosing ALE TOP UP! ❤️"
        );

        bot.sendMessage(chatId, "✅ Order #" + orderId + " marked delivered.");
        return;
      }
    }

  } catch (error) {
    console.error("Callback error:", error.message);
  }
});

// TEXT AND PHOTO HANDLING
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;

  if (!msg.from || msg.from.is_bot) return;

  if (msg.text && (msg.text.startsWith("/start") ||
                   msg.text.startsWith("/cancel"))) {
    return;
  }

  const user = users.get(chatId);
  if (!user) return;

  // PAYMENT SCREENSHOT
  if (user.step === "screenshot") {
    if (!msg.photo) {
      bot.sendMessage(
        chatId,
        "📸 Please send your payment screenshot as a photo."
      );
      return;
    }

    const orderId = String(++orderCounter);

    const order = {
      id: orderId,
      userId: chatId,
      playerId: user.playerId,
      playerName: user.playerName,
      package: user.package,
      payment: user.payment,
      status: "pending"
    };

    orders.set(orderId, order);
    users.delete(chatId);

    const photo = msg.photo[msg.photo.length - 1].file_id;

    await bot.sendPhoto(
      ADMIN_ID,
      photo,
      {
        caption:
          "🔥 NEW UC ORDER\n\n" +
          "Order: #" + orderId + "\n" +
          "User ID: " + chatId + "\n" +
          "Player ID: " + order.playerId + "\n" +
          "Player Name: " + order.playerName + "\n" +
          "Package: " + order.package.uc + "\n" +
          "Price: " + order.package.price + " ETB\n" +
          "Payment: " + order.payment.name + "\n" +
          "Status: PENDING",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "✅ APPROVE",
                callback_data: "admin_approve_" + orderId
              },
              {
                text: "❌ REJECT",
                callback_data: "admin_reject_" + orderId
              }
            ]
          ]
        }
      }
    );

    bot.sendMessage(
      chatId,
      "✅ ORDER SUBMITTED SUCCESSFULLY!\n\n" +
      "Order: #" + orderId + "\n" +
      "Package: " + order.package.uc + "\n" +
      "Price: " + order.package.price + " ETB\n\n" +
      "⏳ Waiting for admin payment verification."
    );

    return;
  }

  if (!msg.text) return;

  // PLAYER ID
  if (user.step === "player_id") {
    const playerId = msg.text.trim();

    if (!/^\d{5,20}$/.test(playerId)) {
      bot.sendMessage(chatId, "❌ Invalid Player ID. Please try again.");
      return;
    }

    user.playerId = playerId;
    user.step = "player_name";
    users.set(chatId, user);

    bot.sendMessage(chatId, "🎮 Enter your PUBG username:");
    return;
  }

  // PLAYER NAME
  if (user.step === "player_name") {
    const playerName = msg.text.trim();

    if (playerName.length < 2 || playerName.length > 40) {
      bot.sendMessage(chatId, "❌ Please enter a valid PUBG username.");
      return;
    }

    user.playerName = playerName;
    user.step = "payment";
    users.set(chatId, user);

    bot.sendMessage(
      chatId,
      "📋 ORDER SUMMARY\n\n" +
      "Player ID: " + user.playerId + "\n" +
      "Username: " + user.playerName + "\n" +
      "Package: " + user.package.uc + "\n" +
      "Price: " + user.package.price + " ETB\n\n" +
      "💳 SELECT PAYMENT METHOD:",
      paymentMenu()
    );
    return;
  }
});

// ERROR HANDLING
bot.on("polling_error", (error) => {
  console.error("Polling error:", error.message);
});

console.log("🔥 ALE TOP UP BOT STARTED!");

