import TelegramBot from 'node-telegram-bot-api';

export type TelegramAlertConfig = {
  botToken: string;
  chatId: string;
};

let bot: TelegramBot | null = null;
let botTokenBound: string | null = null;

function getBot(token: string): TelegramBot {
  if (!bot || botTokenBound !== token) {
    bot = new TelegramBot(token, { polling: false });
    botTokenBound = token;
  }
  return bot;
}

function escMd(s: string): string {
  // Telegram MarkdownV2 escaping (minimal set)
  return s.replace(/([_*\[\]()~`>#+\-=|{}.!\\])/g, '\\$1');
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function sendInsiderAlert(
  cfg: TelegramAlertConfig,
  params: {
    marketName: string;
    outcome: string;
    volumeUsd: number;
    walletAddress: string;
    score: number;
  },
): Promise<void> {
  const b = getBot(cfg.botToken);
  const scanUrl = `https://polygonscan.com/address/${params.walletAddress}`;

  // Use HTML parse mode to avoid MarkdownV2 escaping pitfalls.
  const text =
    `<b>INSIDER</b>\n` +
    `Market: ${escHtml(params.marketName)}\n` +
    `Outcome: ${escHtml(params.outcome)}\n` +
    `Volume: $${params.volumeUsd.toFixed(2)}\n` +
    `Wallet: <code>${escHtml(params.walletAddress)}</code>\n` +
    `Score: ${params.score.toFixed(2)}\n` +
    `<a href="${scanUrl}">Polygonscan</a>`;

  await b.sendMessage(cfg.chatId, text, { parse_mode: 'HTML', disable_web_page_preview: true });
}

