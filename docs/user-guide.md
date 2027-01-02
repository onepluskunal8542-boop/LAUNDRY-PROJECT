# LaundryDesk — Owner User Guide

**Every Order. One Token. Zero Confusion.**

## 1. Sign in
1. Open **LaundryDesk** on your Android phone.
2. Enter your owner email and password → **Sign in**.
3. You stay signed in after closing the app.

Forgot the password? Tap **Forgot password?**, enter your email, open the link it sends, set a new password.

## 2. Home screen
- **+ New order** — start a new order. It also shows the token the next order will receive.
- **Open orders / Outstanding / Collected today / Orders today** — live counts from the cloud.
- **Find an order** — type a token number (e.g. `00012`), a customer name, or a mobile number. Filter by ALL / OPEN / CLOSED.
- **Recent orders** — the newest five, newest first.
- **Settings** — shop name, receipt header/footer, UPI ID.
- **Sign out** — ends your session on this phone.

## 3. Create an order
1. Tap **+ New order**. The card at the top shows the token this order **will** get — it is only reserved when you tap **Create order**.
2. Enter the customer's name and 10-digit mobile number. Repeat customers are recognised by number.
3. Tap clothing items to add them (`Shirt`, `Trouser`, `Saree`, …) or type your own and tap **Add**.
4. Adjust quantities with **− / +**. Removing all of an item deletes the line.
5. Enter the **total amount** you agreed with the customer.
6. Optionally enter an **advance** the customer paid now and choose **CASH** or **UPI**. The balance updates immediately.
7. Check the delivery date (defaults to two days later).
8. Tap **Create order**.

If your internet drops, nothing is saved and you will see a clear error — the app never pretends an order exists when it does not. Tap **Create order** again: a duplicate submit cannot create a second order or a second token.

## 4. Order screen (right after creating)
- The **big token number** is what you write on the clothes tag and tell the customer.
- **Send receipt on WhatsApp** — opens WhatsApp with the receipt already typed for that customer. You press send yourself. The app never claims the message was delivered.
- **Record payment** — see section 5.
- **Close order** — see section 6.

## 5. Collecting money
1. Open the order (search by token).
2. Under **Record payment**, enter the amount and choose **CASH** or **UPI**.
3. Tap **Record payment**. You can take several partial payments; each one is listed with its date and method.
4. Balance = total − everything received. The app refuses amounts larger than the balance left.

Payments can never be edited or deleted. If you make a mistake, record the correcting entry deliberately — the history stays honest.

For UPI, take the payment in your own UPI app and then record it here. LaundryDesk does not connect to any payment gateway and never verifies UPI automatically.

## 6. Closing an order
1. Collect the full balance first.
2. When the balance shows **₹0**, tap **Close order**.
3. Closed orders keep every detail and every payment forever, and appear under the **CLOSED** filter.

The app will not close an order while money is outstanding, and tapping close twice does not corrupt anything.

## 7. Settings
Change your shop name, the receipt header/footer printed in WhatsApp messages, and your UPI ID. New receipts use the new values immediately.

## 8. Good to know
- **Internet is required.** Every order and payment is written straight to the cloud. There is no offline mode and nothing is queued.
- **First request of the day can be slow** (up to ~50 seconds) while the server wakes. Tap **Try again** if you see the "server is starting up" message.
- **Updates arrive automatically.** When an update is ready, the home screen shows **Restart now** — tap it and the app reloads with the newest version. No reinstall needed.
- **One owner account only.** There are no employee logins in v1.
