require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const express = require('express');
const https = require('https');

// Variables de entorno
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const PORT = process.env.PORT || 3000;

console.log('TELEGRAM_TOKEN está definido:', !!TELEGRAM_TOKEN);
console.log('DEEPSEEK_API_KEY está definido:', !!DEEPSEEK_API_KEY);

if (!TELEGRAM_TOKEN) {
  console.error('ERROR: TELEGRAM_TOKEN no está definido en las variables de entorno');
  process.exit(1);
}

if (!DEEPSEEK_API_KEY) {
  console.error('ERROR: DEEPSEEK_API_KEY no está definido en las variables de entorno');
  process.exit(1);
}

// Inicializar bot
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

// Historial de conversaciones por usuario
const conversations = {};

// Función para llamar a DeepSeek usando https nativo
function askDeepSeek(messages) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({
      model: 'deepseek-chat',
      messages: messages,
      max_tokens: 2000,
      temperature: 0.7
    });

    const options = {
      hostname: 'api.deepseek.com',
      path: '/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Length': data.length
      }
    };

    const req = https.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          if (parsed.choices && parsed.choices[0] && parsed.choices[0].message) {
            resolve(parsed.choices[0].message.content);
          } else {
            reject(new Error('Respuesta inválida de DeepSeek: ' + responseData));
          }
        } catch (e) {
          reject(new Error('Error parseando respuesta: ' + responseData));
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(data);
    req.end();
  });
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

