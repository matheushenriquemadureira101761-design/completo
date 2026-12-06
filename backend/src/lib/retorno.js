// Retorno Inteligente: decide se uma carga aberta combina com a rota de um motorista. Função pura (sem banco).
// É só uma SUGESTÃO: quem aceita, de cada lado, é sempre uma pessoa.
import { distanciaKm } from './distancia.js';
import { aceitaCargas, disponivelNaData } from './veiculos.js';
import { diferencaDias } from './datas.js';

/** Quantos dias de folga entre a saída do motorista e a data que a carga pede. */
export const FOLGA_DIAS = 1;
/** Quando a carga não diz o peso, não dá para barrar por capacidade (a pessoa confirma depois). */

/**
 * @param rota    { origem:{cidade,uf}, destino:{cidade,uf}, saida:'AAAA-MM-DD', desvioKm }
 * @param carga   { carga, pesoKg, origem:{cidade,uf}, destino:{cidade,uf}, dataDesejada, dataFim }
 * @param veiculo { status, cargas, capacidadeKg, disponivelEm, indisponiveis }
 * @returns {{ ok:boolean, motivo?:string, pontos?:number, kmOrigem?:number, kmDestino?:number }}
 */
export function combinaComRota(rota, carga, veiculo) {
  if (veiculo.status !== 'ativo') return { ok: false, motivo: 'veiculo_indisponivel' };
  if (!aceitaCargas(veiculo, [carga.carga])) return { ok: false, motivo: 'carga_incompativel' }; // não basta ser caminhão: tem que aceitar a carga
  if (carga.pesoKg && veiculo.capacidadeKg && veiculo.capacidadeKg < carga.pesoKg) return { ok: false, motivo: 'capacidade' };

  // Data: a saída precisa cair no período da carga (com 1 dia de folga) e o veículo precisa estar livre nela.
  const inicio = carga.dataDesejada;
  const fim = carga.dataFim || carga.dataDesejada;
  const antes = diferencaDias(rota.saida, inicio); // >0 = a carga pede depois da saída
  const depois = diferencaDias(fim, rota.saida); // >0 = a saída é depois do fim do período
  if (antes > FOLGA_DIAS || depois > FOLGA_DIAS) return { ok: false, motivo: 'data' };
  if (!disponivelNaData(veiculo, rota.saida)) return { ok: false, motivo: 'veiculo_ocupado' };

  // Região: a carga sai perto da origem do motorista e vai perto do destino dele (dentro do desvio que ele aceita).
  const kmOrigem = distanciaKm(rota.origem.cidade, rota.origem.uf, carga.origem.cidade, carga.origem.uf);
  const kmDestino = distanciaKm(rota.destino.cidade, rota.destino.uf, carga.destino.cidade, carga.destino.uf);
  if (kmOrigem == null || kmDestino == null) return { ok: false, motivo: 'cidade_desconhecida' };
  if (kmOrigem > rota.desvioKm || kmDestino > rota.desvioKm) return { ok: false, motivo: 'rota' };

  // Quanto mais perto e mais exata a data, mais alto na lista (0 a 100).
  const folga = Math.max(rota.desvioKm, 1);
  const perto = 1 - (kmOrigem + kmDestino) / (2 * folga);
  const dataExata = antes <= 0 && depois <= 0 ? 1 : 0.5;
  return { ok: true, pontos: Math.round((perto * 70 + dataExata * 30) * 10) / 10, kmOrigem, kmDestino };
}
