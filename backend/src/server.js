import { config } from './config.js';
import { problemasDeAmbiente } from './lib/ambiente.js';
import { criarApp } from './app.js';
import { migrar } from './migrar.js';
import { zerarBancoDeTeste } from './zerar-teste.js';
import { importarGuiaOsm } from './importar-guia.js';
import { iniciarRotinas } from './jobs/rotinas.js';
import { whatsappConfigurado } from './services/mensagens/whatsapp.js';

const problemas = problemasDeAmbiente();
if (problemas.length) {
  console.error(`Configuração insegura para produção:\n - ${problemas.join('\n - ')}`);
  if (!process.env.PERMITIR_AMBIENTE_INCOMPLETO) { console.error('O servidor não vai subir. (Para ignorar de propósito: PERMITIR_AMBIENTE_INCOMPLETO=1)'); process.exit(1); }
}

await migrar();
await zerarBancoDeTeste();
await importarGuiaOsm();
criarApp().listen(config.porta, () => {
  console.log(`AGROVINC rodando na porta ${config.porta}`);
  if (!whatsappConfigurado()) console.log('WhatsApp em MODO SIMULAÇÃO: as mensagens aparecem aqui no terminal. Preencha WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID no .env.');
  if (config.modoTeste) console.log('MODO_TESTE ligado: códigos aparecem na resposta da API e dá para simular pagamentos. Desligue em produção.');
});
iniciarRotinas();
