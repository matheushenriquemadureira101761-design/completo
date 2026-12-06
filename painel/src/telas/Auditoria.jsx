import { dataHoraBR } from '../api.js';
import { Cabecalho, Estado, useLista } from './comum.jsx';

/** O que a equipe mudou no painel (as últimas 200 ações). Consultas não aparecem. */
export default function Auditoria() {
  const { dados, erro, carregando, carregar } = useLista('/auditoria');
  return (
    <section>
      <Cabecalho titulo="Auditoria"><button type="button" className="botao leve" onClick={carregar}>Atualizar</button></Cabecalho>
      <p className="explica">Toda ação que muda algo (suspender, pausar, cancelar, liberar Pró...) fica registrada com o endereço de quem fez. O painel usa uma chave compartilhada, por isso o registro guarda o IP.</p>
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !dados.itens.length ? 'Nenhuma ação registrada ainda.' : null} aoTentar={carregar} />
      {dados?.itens.length > 0 && (
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Quando</th><th>Ação</th><th>Alvo</th><th>Detalhe</th><th>IP</th></tr></thead>
          <tbody>{dados.itens.map((a) => (
            <tr key={a.id}><td className="sem-quebra">{dataHoraBR(a.em)}</td><td>{a.metodo} {a.caminho}</td><td>{a.alvo ?? ''}</td><td>{Object.entries(a.detalhe ?? {}).map(([k, v]) => `${k}: ${v}`).join(', ')}</td><td>{a.ip}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
