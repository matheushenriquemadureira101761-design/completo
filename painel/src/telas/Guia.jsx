import { useCallback, useEffect, useState } from 'react';
import { api, dataHoraBR } from '../api.js';
import { Cabecalho, Estado } from './comum.jsx';

const VAZIO = { id: null, nome: '', tipo: 'oficina', servicos: '', cidade: '', uf: 'MT', endereco: '', site: '', foto: '', email: '', telefone: '', cnpj: '', fonte: '', comercial: false };
const campo = { minHeight: 36, padding: '4px 8px', width: '100%' };

/** Guia da região: a equipe cadastra à mão empresas reais (só empresa, telefone comercial público). O app só mostra; ninguém é contatado. */
export default function Guia() {
  const [d, setD] = useState(null);
  const [pedidos, setPedidos] = useState([]);
  const [erro, setErro] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busca, setBusca] = useState('');
  const [f, setF] = useState(null); // formulário aberto
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    try { const [a, b] = await Promise.all([api('/guia'), api('/guia/pedidos')]); setD(a); setPedidos(b.itens); } catch (e) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro || !d) return <section><Cabecalho titulo="Guia da região" /><Estado erro={erro} carregando={!erro} aoTentar={carregar} /></section>;

  const q = busca.trim().toLowerCase();
  const itens = d.itens.filter((e) => !q || `${e.nome} ${e.cidade} ${e.tipoNome} ${e.servicos}`.toLowerCase().includes(q));

  async function salvar() {
    setSalvando(true); setMsg(null);
    try {
      const { id, ...corpo } = f;
      await api(id ? `/guia/${id}/editar` : '/guia', { metodo: 'POST', corpo });
      setF(null); setMsg(id ? 'Empresa atualizada.' : 'Empresa cadastrada.'); carregar();
    } catch (e) { setMsg(e.message); } finally { setSalvando(false); }
  }
  async function acao(caminho, corpo, pergunta) {
    if (pergunta && !window.confirm(pergunta)) return;
    try { await api(caminho, { metodo: 'POST', corpo }); carregar(); } catch (e) { setMsg(e.message); }
  }
  const editar = (e) => setF({ id: e.id, nome: e.nome, tipo: e.tipo, servicos: e.servicos, cidade: e.cidade, uf: e.uf, endereco: e.endereco, site: e.site, foto: e.foto, email: e.email, telefone: e.telefoneBR, cnpj: e.cnpj, fonte: e.fonte, comercial: true });
  const mudar = (k) => (ev) => setF({ ...f, [k]: ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value });

  return (
    <section>
      <Cabecalho titulo="Guia da região">
        <button type="button" className="botao principal" onClick={() => { setMsg(null); setF({ ...VAZIO }); }}>Nova empresa</button>
      </Cabecalho>
      <p className="explica">Empresas e serviços do campo da região (oficina, drone, avião, guincho, revenda…), cadastradas por você a partir de informação comercial pública. O app mostra a lista; <strong>ninguém é contatado</strong> por aqui. Só empresa, nunca pessoa física, e só telefone comercial.</p>
      {msg && <p role="status" className="aviso">{msg}</p>}

      {f && (
        <div style={{ border: '1.5px solid #0F3D2E', borderRadius: 10, padding: 14, margin: '12px 0', background: '#fff', display: 'grid', gap: 10, maxWidth: 640 }}>
          <strong>{f.id ? 'Editar empresa' : 'Nova empresa'}</strong>
          <label>Nome da empresa<input style={campo} value={f.nome} onChange={mudar('nome')} maxLength={120} /></label>
          <label>Tipo de serviço
            <select style={campo} value={f.tipo} onChange={mudar('tipo')}>{d.tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
          </label>
          <label>O que faz (opcional)<input style={campo} value={f.servicos} onChange={mudar('servicos')} maxLength={300} placeholder="Ex.: conserto de colheitadeira e trator" /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
            <label>Cidade (escreva certinho, com acento)<input style={campo} value={f.cidade} onChange={mudar('cidade')} placeholder="Nova Xavantina" /></label>
            <label>UF<input style={campo} value={f.uf} onChange={(ev) => setF({ ...f, uf: ev.target.value.toUpperCase().slice(0, 2) })} /></label>
          </div>
          <label>Endereço (opcional)<input style={campo} value={f.endereco} onChange={mudar('endereco')} maxLength={200} /></label>
          <label>Site da empresa (opcional)<input style={campo} value={f.site} onChange={mudar('site')} placeholder="www.empresa.com.br" maxLength={200} /></label>
          <label>E-mail comercial (opcional)<input style={campo} value={f.email} onChange={mudar('email')} placeholder="contato@empresa.com.br" maxLength={120} /></label>
          <label>Foto da empresa (opcional: link da imagem, começando com https://)<input style={campo} value={f.foto} onChange={mudar('foto')} placeholder="https://…/fachada.jpg" maxLength={300} /></label>
          <label>Telefone comercial público (opcional)<input style={campo} value={f.telefone} onChange={mudar('telefone')} placeholder="(66) 3438-0000" /></label>
          <label>CNPJ (opcional)<input style={campo} value={f.cnpj} onChange={mudar('cnpj')} placeholder="00.000.000/0000-00" /></label>
          <label>De onde veio a informação (só a equipe vê)<input style={campo} value={f.fonte} onChange={mudar('fonte')} maxLength={200} placeholder="Ex.: site da empresa, Google Maps" /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <input type="checkbox" checked={f.comercial} onChange={mudar('comercial')} style={{ width: 20, height: 20, marginTop: 2 }} />
            <span>Confirmo que é uma <strong>empresa</strong> (não pessoa física) e que o telefone é <strong>comercial e público</strong>.</span>
          </label>
          <div className="acoes">
            <button type="button" className="botao principal" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            <button type="button" className="botao leve" onClick={() => setF(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {pedidos.length > 0 && (
        <>
          <h3>Pedidos das empresas ({pedidos.length})</h3>
          <p className="explica"><small>Quem diz ser dono, quer corrigir ou remover. Confira, resolva por aqui (editar/remover) e marque como resolvido. O app não avisa a pessoa sozinho.</small></p>
          <div className="tabela-rolagem"><table>
            <thead><tr><th>Quando</th><th>Empresa</th><th>Pedido</th><th>Pessoa</th><th></th></tr></thead>
            <tbody>{pedidos.map((p) => (
              <tr key={p.id}>
                <td className="sem-quebra">{dataHoraBR(p.criadoEm)}</td><td>{p.empresa}</td>
                <td><strong>{p.tipoNome}</strong>{p.mensagem && <><br /><small>{p.mensagem}</small></>}</td>
                <td>{p.pessoa}{p.whatsapp && <><br /><small>{p.whatsapp}</small></>}</td>
                <td><button type="button" className="botao leve" onClick={() => acao(`/guia/pedidos/${p.id}/resolver`)}>Resolvido</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        </>
      )}

      <h3 style={{ marginTop: 22 }}>Empresas cadastradas ({d.itens.length})</h3>
      <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, cidade ou tipo…" style={{ ...campo, maxWidth: 420, marginBottom: 10 }} aria-label="Buscar empresa" />
      {!d.itens.length && <p className="explica">Nenhuma empresa ainda. Clique em “Nova empresa” para cadastrar a primeira.</p>}
      {itens.length > 0 && (
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Empresa</th><th>Tipo</th><th>Cidade</th><th>Telefone</th><th>No app</th><th></th></tr></thead>
          <tbody>{itens.map((e) => (
            <tr key={e.id}>
              <td><strong>{e.nome}</strong>{e.servicos && <><br /><small>{e.servicos}</small></>}</td>
              <td>{e.tipoNome}</td><td className="sem-quebra">{e.cidade}-{e.uf}</td><td className="sem-quebra">{e.telefoneBR || '—'}</td>
              <td>{e.visivel ? 'Aparece' : 'Escondida'}</td>
              <td className="sem-quebra">
                <button type="button" className="botao leve" onClick={() => { setMsg(null); editar(e); }}>Editar</button>{' '}
                <button type="button" className="botao leve" onClick={() => acao(`/guia/${e.id}/visivel`, { visivel: !e.visivel })}>{e.visivel ? 'Esconder' : 'Mostrar'}</button>{' '}
                <button type="button" className="botao leve" onClick={() => acao(`/guia/${e.id}/remover`, null, `Apagar ${e.nome} do guia? Não dá para desfazer.`)}>Apagar</button>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
