-- Telegram: a student links their chat once (/start <token> from the app), invitations remember their message
-- so it can be updated later ("Du bist dabei", "Schon voll").
alter table students
  add column telegram_chat_id bigint unique,
  add column telegram_link_token text unique,
  add column telegram_link_expires_at timestamptz;

-- Set while the message still shows buttons; cleared once it has been updated with the final answer.
alter table invitations add column telegram_message_id bigint;
