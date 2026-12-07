import { useState } from 'react';
import { api, dataHoraBR } from '../api.js';
import { Cabecalho, Estado, useLista } from './comum.jsx';

function Registro({ r, aoResolver }) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  async function resolver() {
    setSalvando(true); setErro(null);
    try { await api(`/relatos/${r.id}/resolver`, { metodo: 'POST', corpo: {} }); aoResolver(); } catch (e) { setErro(e.message); setSalvando(false); }
  }
  return (
    <article className="denuncia ok">
      <div className="denuncia-topo">
        <h2>{r.numero ? `Erro nº ${r.numero}` : 'Relato sem número de erro'}{r.codigo ? ` · ${r.codigo}` : ''}</h2>
        <span className="prazo-texto">{dataHoraBR(r.criadoEm)}</span>
      </div>
      <p className="denuncia-quem">{r.pessoa}{r.whatsapp ? ` · WhatsApp ${r.whatsapp}` : ''} · {r.plataforma ?? 'aparelho ?'}{r.versao ? ` · versão ${r.versao}` : ''}{r.tela ? ` · tela ${r.tela}` : ''}</p>
      {r.mensagem ? <p className="explica">O que apareceu: {r.mensagem}</p> : null}
      {r.descricao ? <p className="denuncia-motivos">“{r.descricao}”</p> : null}
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      {r.situacao !== 'resolvido' && <div className="acoes"><button type="button" className="botao" disabled={salvando} onClick={resolver}>{salvando ? 'Salvando…' : 'Marcar como resolvido'}</button></div>}
    </article>
  );
}

/** Problemas que as pessoas mandaram pelo app: número do erro, tela, aparelho e o que elas contaram. */
export default function Relatos() {
  const [situacao, setSituacao] = useState('novo');
  const { dados, erro, carregando, carregar } = useLista(`/relatos?situacao=${situacao}`);
  const lista = dados?.itens ?? [];
  return (
    <section>
      <Cabecalho titulo="Problemas relatados">
        <button type="button" className="botao leve" onClick={carregar}>Atualizar</button>
      </Cabecalho>
      <p className="explica">Quando algo dá erro no app, a pessoa vê um número (ex.: “Erro 1042”) e pode mandar para cá. Procure o número no código para achar o problema.</p>
      <div className="acoes">
        {['novo', 'resolvido'].map((s) => <button key={s} type="button" className={situacao === s ? 'botao' : 'botao leve'} onClick={() => setSituacao(s)}>{s === 'novo' ? 'Novos' : 'Resolvidos'}</button>)}
      </div>
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !lista.length ? 'Nenhum problema relatado.' : null} aoTentar={carregar} />
      <div className="fila">{lista.map((r) => <Registro key={r.id} r={r} aoResolver={carregar} />)}</div>
    </section>
  );
}
