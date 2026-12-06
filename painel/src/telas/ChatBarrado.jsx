import { useState } from 'react';
import { api, dataHoraBR } from '../api.js';
import { Cabecalho, Estado, useLista } from './comum.jsx';

const MOTIVOS = {
  telefone: 'Número de telefone', email: 'E-mail', link: 'Link', usuario: 'Perfil de rede social',
  aplicativo: 'Citou aplicativo de contato', pedido_de_contato: 'Pediu contato fora do app',
};

function Registro({ b, aoRevisar }) {
  const [salvando, setSalvando] = useState(null);
  const [erro, setErro] = useState(null);
  async function revisar(situacao) {
    setSalvando(situacao); setErro(null);
    try { await api(`/chat/bloqueadas/${b.id}/revisar`, { metodo: 'POST', corpo: { situacao } }); aoRevisar(); } catch (e) { setErro(e.message); setSalvando(null); }
  }
  return (
    <article className="denuncia ok">
      <div className="denuncia-topo">
        <h2>{MOTIVOS[b.motivo] ?? b.motivo}</h2>
        <span className="prazo-texto">{dataHoraBR(b.criadoEm)}</span>
      </div>
      <p className="denuncia-quem">Enviada por {b.autor ?? 'conta apagada'}. Esta mensagem não chegou ao destinatário.</p>
      <p className="denuncia-motivos">“{b.corpo}”</p>
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      {b.situacao === 'pendente' ? (
        <div className="acoes">
          <button type="button" className="botao leve" disabled={!!salvando} onClick={() => revisar('falso_positivo')}>{salvando === 'falso_positivo' ? 'Salvando…' : 'Foi engano do filtro'}</button>
          <button type="button" className="botao perigo" disabled={!!salvando} onClick={() => revisar('confirmada')}>{salvando === 'confirmada' ? 'Salvando…' : 'Confirmar: era desvio de contato'}</button>
        </div>
      ) : <p className="explica">Situação: {b.situacao === 'confirmada' ? 'confirmada' : 'engano do filtro'}</p>}
    </article>
  );
}

/** Mensagens do chat barradas pelo filtro de contato: a equipe confere se foi engano e ajuda a melhorar o filtro. */
export default function ChatBarrado() {
  const [situacao, setSituacao] = useState('pendente');
  const { dados, erro, carregando, carregar } = useLista(`/chat/bloqueadas?situacao=${situacao}`);
  const lista = dados?.itens ?? [];
  return (
    <section>
      <Cabecalho titulo="Chat: mensagens barradas">
        <button type="button" className="botao leve" onClick={carregar}>Atualizar</button>
      </Cabecalho>
      <p className="explica">O chat do plano Gratuito barra telefone, e-mail, link e pedido de contato fora do app. Confira se o filtro errou.</p>
      <div className="acoes">
        {['pendente', 'falso_positivo', 'confirmada'].map((s) => (
          <button key={s} type="button" className={situacao === s ? 'botao' : 'botao leve'} onClick={() => setSituacao(s)}>
            {s === 'pendente' ? 'Para revisar' : s === 'falso_positivo' ? 'Enganos do filtro' : 'Confirmadas'}
          </button>
        ))}
      </div>
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !lista.length ? 'Nada por aqui.' : null} aoTentar={carregar} />
      <div className="fila">{lista.map((b) => <Registro key={b.id} b={b} aoRevisar={carregar} />)}</div>
    </section>
  );
}
