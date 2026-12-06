import { useLocalSearchParams } from 'expo-router';
import FormularioVeiculo from '../../componentes/FormularioVeiculo';

// "/veiculo/novo" cadastra; "/veiculo/12" edita o veículo 12.
export default function Veiculo() {
  const { id } = useLocalSearchParams();
  return <FormularioVeiculo veiculoId={id === 'novo' ? null : String(id)} />;
}
