
const TelegramBot = require('node-telegram-bot-api');
const express = require('express');

// Variables de entorno (las pondremos en Railway)
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const PORT = process.env.PORT || 3000;

// Inicializar bot
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

// Historial de conversaciones por usuario
const conversations = {};

// Función para llamar a DeepSeek
async function askDeepSeek(messages) {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: messages,
      max_tokens: 2000,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    throw new Error(`DeepSeek error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// Comando /start
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  conversations[chatId] = [];
  bot.sendMessage(chatId, 
    '🤖 *Agente de Código activado*\n\n' +
    'Soy tu asistente personal de programación. Puedo ayudarte con:\n' +
    '• Escribir y revisar código\n' +
    '• Debuggear errores\n' +
    '• Explicar conceptos técnicos\n' +
    '• Arquitectura de proyectos\n\n' +
    'Escribe tu consulta o pega tu código.\n' +
    'Usa /reset para borrar la conversación.',
    { parse_mode: 'Markdown' }
  );
});

// Comando /reset
bot.onText(/\/reset/, (msg) => {
  const chatId = msg.chat.id;
  conversations[chatId] = [];
  bot.sendMessage(chatId, '🗑️ Conversación reiniciada. Empecemos de nuevo.');
});

// Comando /codigo - modo especial para código puro
bot.onText(/\/codigo (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const prompt = match[1];
  
  bot.sendChatAction(chatId, 'typing');
  
  try {
    const messages = [
      { role: 'system', content: 'Eres un experto programador. Responde SOLO con código, sin explicaciones. Usa comentarios en el código si es necesario.' },
      { role: 'user', content: prompt }
    ];
    
    const reply = await askDeepSeek(messages);
    bot.sendMessage(chatId, '```\n' + reply + '\n```', { parse_mode: 'Markdown' });
  } catch (error) {
    console.error(error);
    bot.sendMessage(chatId, '❌ Error al generar código. Intenta de nuevo.');
  }
});

// Mensajes normales
bot.on('message', async (msg) => {
  if (msg.text && msg.text.startsWith('/')) return;
  
  const chatId = msg.chat.id;
  const userMessage = msg.text;

  if (!userMessage) return;

  if (!conversations[chatId]) {
    conversations[chatId] = [
      { role: 'system', content: 'Eres un agente de código experto. Ayudas con programación, debugging, arquitectura de software y mejores prácticas. Responde en español a menos que se pida otro idioma. Sé conciso pero completo.' }
    ];
  }

  conversations[chatId].push({ role: 'user', content: userMessage });
  bot.sendChatAction(chatId, 'typing');

  try {
    const reply = await askDeepSeek(conversations[chatId]);
    conversations[chatId].push({ role: 'assistant', content: reply });

    if (reply.length > 4000) {
      const chunks = reply.match(/.{1,4000}/g);
      for (const chunk of chunks) {
        await bot.sendMessage(chatId, chunk);
      }
    } else {
      await bot.sendMessage(chatId, reply);
    }

  } catch (error) {
    console.error('Error:', error);
    bot.sendMessage(chatId, '❌ Error al conectar con DeepSeek. Reintentando...');
  }
});

// Servidor web para Railway
const app = express();
app.get('/', (req, res) => {
  res.json({ 
    status: 'online', 
    bot: 'Agente de Código', 
    model: 'DeepSeek-V3',
    uptime: process.uptime()
  });
});
app.listen(PORT, () => {
  console.log(`🤖 Agente de Código activo en puerto ${PORT}`);
});

console.log('🚀 Bot iniciado...');

