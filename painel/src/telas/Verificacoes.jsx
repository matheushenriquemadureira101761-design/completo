import { useState } from 'react';
import { api, chaveSalva, dataHoraBR } from '../api.js';
import { Cabecalho, Estado, useLista } from './comum.jsx';

/** Documentos de identidade esperando conferência. O arquivo só abre aqui, com a chave da equipe, e é apagado após a decisão. */
export default function Verificacoes() {
  const { dados, erro, carregando, carregar } = useLista('/verificacoes');
  const [imagem, setImagem] = useState(null);
  const [msg, setMsg] = useState(null);

  async function ver(id) {
    setMsg(null);
    const r = await fetch(`/admin/verificacoes/${id}/documento`, { headers: { 'X-Admin-Token': chaveSalva() } });
    if (!r.ok) { setMsg('Não foi possível abrir o documento.'); return; }
    setImagem({ id, url: URL.createObjectURL(await r.blob()) });
  }
  async function decidir(id, decisao) {
    let motivo;
    if (decisao === 'recusar') { motivo = window.prompt('Motivo da recusa (a pessoa vai ler):'); if (!motivo) return; }
    try { await api(`/verificacoes/${id}/decidir`, { metodo: 'POST', corpo: { decisao, motivo } }); setImagem(null); carregar(); }
    catch (e) { setMsg(e.message); }
  }
  return (
    <section>
      <Cabecalho titulo="Verificação de identidade"><button type="button" className="botao leve" onClick={carregar}>Atualizar</button></Cabecalho>
      <p className="explica">Confira se o documento é legível, do tipo informado e se o nome bate com o cadastro. Aprovar dá o selo "verificado". Depois da decisão o arquivo é apagado.</p>
      {msg && <p role="alert">{msg}</p>}
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !dados.itens.length ? 'Nenhum documento esperando.' : null} aoTentar={carregar} />
      {dados?.itens.length > 0 && (
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Enviado</th><th>Pessoa</th><th>Documento</th><th></th></tr></thead>
          <tbody>{dados.itens.map((v) => (
            <tr key={v.id}>
              <td className="sem-quebra">{dataHoraBR(v.enviadaEm)}</td>
              <td>{v.usuario.nome} ({v.usuario.cidade}-{v.usuario.uf})</td>
              <td>{v.tipoNome}</td>
              <td className="sem-quebra">
                <button type="button" className="botao leve" onClick={() => ver(v.id)}>Ver</button>{' '}
                <button type="button" className="botao" onClick={() => decidir(v.id, 'aprovar')}>Aprovar</button>{' '}
                <button type="button" className="botao leve" onClick={() => decidir(v.id, 'recusar')}>Recusar</button>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {imagem && <img src={imagem.url} alt="Documento enviado" style={{ maxWidth: '100%', maxHeight: 520, marginTop: 14, borderRadius: 8 }} />}
    </section>
  );
}
