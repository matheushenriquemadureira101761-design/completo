// Dados da própria pessoa: favoritos e exportação completa (LGPD: direito de acesso e portabilidade).
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { perfilPublico } from './usuarios.js';

const MAX_FAVORITOS = 200;

export async function favoritar(usuario, anuncioId) {
  const a = (await consulta(`SELECT id, fornecedor_id FROM anuncios WHERE id = $1 AND status = 'ativo'`, [anuncioId])).rows[0];
  if (!a) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
  if (String(a.fornecedor_id) === String(usuario.id)) throw new ErroApp(400, 'Este anúncio é seu.', 'proprio_anuncio');
  const total = (await consulta('SELECT COUNT(*)::int AS n FROM favoritos WHERE usuario_id = $1', [usuario.id])).rows[0].n;
  if (total >= MAX_FAVORITOS) throw new ErroApp(409, `Você pode salvar até ${MAX_FAVORITOS} anúncios. Remova algum para salvar outro.`, 'muitos_favoritos');
  await consulta('INSERT INTO favoritos (usuario_id, anuncio_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [usuario.id, anuncioId]);
  return { favorito: true };
}

export async function desfavoritar(usuario, anuncioId) {
  await consulta('DELETE FROM favoritos WHERE usuario_id = $1 AND anuncio_id = $2', [usuario.id, anuncioId]);
  return { favorito: false };
}

export async function ehFavorito(usuarioId, anuncioId) {
  return (await consulta('SELECT 1 FROM favoritos WHERE usuario_id = $1 AND anuncio_id = $2', [usuarioId, anuncioId])).rowCount > 0;
}

/** Todos os dados que a AGROVINC guarda sobre a pessoa, num arquivo só. Senhas e códigos nunca saem. */
export async function exportarDados(usuario) {
  const id = usuario.id;
  const q = async (sql, v = [id]) => (await consulta(sql, v)).rows;
  const [anuncios, veiculos, orcamentos, operacoes, conversas, mensagens, avaliacoesDadas, avaliacoesRecebidas, favoritos, rotas, cargas, interesses, notificacoes, pagamentos, bloqueios, denuncias, denunciasPessoas, demandas, propostasDemanda, alertas, frota] = await Promise.all([
    q('SELECT id, categoria, segmento, titulo, descricao, preco_centavos, unidade, cidade, uf, status, criado_em FROM anuncios WHERE fornecedor_id = $1 ORDER BY id'),
    q('SELECT id, tipo, marca_modelo, capacidade_kg, cargas, segmentos, cidade, uf, status, criado_em FROM veiculos WHERE dono_id = $1 ORDER BY id'),
    q('SELECT id, anuncio_id, contratante_id, fornecedor_id, mensagem, data_desejada, data_fim, origem_cidade, origem_uf, destino_cidade, destino_uf, carga, proposta_centavos, status, criado_em FROM orcamentos WHERE contratante_id = $1 OR fornecedor_id = $1 ORDER BY id'),
    q('SELECT id, titulo, estado, valor_centavos, data_servico, origem_cidade, destino_cidade, criado_em, concluida_em FROM operacoes WHERE contratante_id = $1 OR prestador_id = $1 OR motorista_id = $1 ORDER BY id'),
    q('SELECT id, titulo, criado_em FROM conversas WHERE contratante_id = $1 OR fornecedor_id = $1 ORDER BY id'),
    q(`SELECT m.id, m.conversa_id, m.tipo, m.corpo, m.criado_em, (m.autor_id = $1) AS minha FROM chat_mensagens m JOIN conversas c ON c.id = m.conversa_id
       WHERE c.contratante_id = $1 OR c.fornecedor_id = $1 ORDER BY m.id LIMIT 5000`),
    q('SELECT orcamento_id, operacao_id, nota, comentario, criado_em FROM avaliacoes WHERE contratante_id = $1'),
    q('SELECT nota, comentario, criado_em FROM avaliacoes WHERE fornecedor_id = $1'),
    q('SELECT anuncio_id, criado_em FROM favoritos WHERE usuario_id = $1'),
    q('SELECT id, origem_cidade, destino_cidade, saida, status, criado_em FROM rotas_estrada WHERE usuario_id = $1'),
    q('SELECT id, carga, peso_kg, origem_cidade, destino_cidade, data_desejada, status, criado_em FROM pedidos_carga WHERE contratante_id = $1'),
    q('SELECT id, pedido_carga_id, valor_centavos, status, criado_em FROM interesses_carga WHERE transportador_id = $1'),
    q('SELECT tipo, titulo, corpo, lida_em, criado_em FROM notificacoes WHERE usuario_id = $1 ORDER BY id DESC LIMIT 500'),
    q('SELECT origem, metodo, valor_centavos, pago_em, vence_em FROM pagamentos WHERE usuario_id = $1 ORDER BY id'),
    q('SELECT bloqueado_id, criado_em FROM bloqueios WHERE bloqueador_id = $1'),
    q('SELECT anuncio_id, motivo, detalhe, status, criado_em FROM denuncias WHERE denunciante_id = $1'),
    q('SELECT denunciado_id, motivo, detalhe, status, criado_em FROM denuncias_pessoas WHERE denunciante_id = $1'),
    q('SELECT id, categoria, titulo, descricao, cidade, uf, quantidade, unidade, data_desejada, data_fim, status, criado_em FROM demandas WHERE contratante_id = $1 ORDER BY id'),
    q('SELECT id, demanda_id, anuncio_id, valor_centavos, mensagem, status, criado_em FROM propostas_demanda WHERE fornecedor_id = $1 ORDER BY id'),
    q('SELECT cidade, uf, raio_km, carga, criado_em FROM alertas_estrada WHERE usuario_id = $1'),
    q('SELECT dono_id, usuario_id, papel, status, criado_em FROM frota_membros WHERE dono_id = $1 OR usuario_id = $1'),
  ]);
  const { whatsapp, email, ...resto } = perfilPublico(usuario);
  return {
    geradoEm: new Date().toISOString(),
    aviso: 'Este arquivo reúne os dados que a AGROVINC guarda sobre você. Senha e códigos de acesso não são incluídos por segurança.',
    perfil: { ...resto, whatsapp, email, cnpj: usuario.cnpj ?? null, telefone: usuario.telefone ?? null, criadoEm: usuario.criado_em, aceiteTermosEm: usuario.aceite_termos_em, versaoTermos: usuario.versao_termos },
    anuncios, veiculos, pedidos: orcamentos, negocios: operacoes, conversas, mensagens, avaliacoesQueFiz: avaliacoesDadas, avaliacoesQueRecebi: avaliacoesRecebidas,
    favoritos, rotasNaEstrada: rotas, cargasAbertas: cargas, ofertasEmCargas: interesses, notificacoes, pagamentos, pessoasBloqueadas: bloqueios, denunciasQueFiz: denuncias, denunciasDePessoasQueFiz: denunciasPessoas,
    pedidosPreciso: demandas, respostasAPedidosPreciso: propostasDemanda, alertasDeEstrada: alertas, frota,
  };
}
