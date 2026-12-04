import type { Product } from '../data/musicData';

// Vitrine provisória da coleção oficial. Não lê rascunhos do Supabase sem autorização
// nem altera produtos, estoque, permissões ou pagamentos na base comercial.
// As quatro fotografias já estão armazenadas em um bucket público da própria Tutti.
// Abertura comercial exige backend completo e aprovação explícita.
// Nunca habilitar apenas alterando o estoque ou a publicação do catálogo.
export const TUTTI_STORE_PHYSICAL_SALES_ENABLED = false;

export const TUTTI_SHIRT_COMING_SOON_ID = 6;

export const TUTTI_SHIRT_TEASER: Product = {
  id: TUTTI_SHIRT_COMING_SOON_ID,
  name: 'Camisa Oversized Tutti — Coleção Oficial',
  price: 149.9,
  category: 'Vestuário',
  image: 'https://viwxalwpvuvgcyxsdjbi.supabase.co/storage/v1/object/public/produtos-loja/produtos/1796411891103_1_Retrato_Urbano_no_Est_dio_Musical-6.png',
  images: [
    'https://viwxalwpvuvgcyxsdjbi.supabase.co/storage/v1/object/public/produtos-loja/produtos/1796411891103_1_Retrato_Urbano_no_Est_dio_Musical-6.png',
    'https://viwxalwpvuvgcyxsdjbi.supabase.co/storage/v1/object/public/produtos-loja/produtos/1796411892214_2_Estilo_urbano_no_est_dio_musical-4.png',
    'https://viwxalwpvuvgcyxsdjbi.supabase.co/storage/v1/object/public/produtos-loja/produtos/1796411893361_3_Retrato_Urbano_com_Som_e_Estilo-3.png',
    'https://viwxalwpvuvgcyxsdjbi.supabase.co/storage/v1/object/public/produtos-loja/produtos/1796411894027_4_M_sico_Urbano_com_Logo_Ornamental-2.png'
  ],
  rating: 0,
  reviewsCount: 0,
  description: 'Malha fio 20.1, modelagem Oversized, identidade oficial Tutti',
  badge: 'Coleção Oficial',
  inStock: false,
  published: false,
  comingSoon: true,
  order: 1,
};

export function isStoreProductUnavailable(product: Product): boolean {
  // O bloqueio da coleção oficial permanece mesmo que algum indicador visual
  // de estoque seja alterado antes do lançamento comercial.
  return !TUTTI_STORE_PHYSICAL_SALES_ENABLED ||
    product.id === TUTTI_SHIRT_COMING_SOON_ID ||
    product.comingSoon === true ||
    !product.inStock;
}

export function withComingSoonShirt(products: Product[]): Product[] {
  // O teaser tem prioridade mesmo que dados de catálogo da mesma ID vazem
  // por engano para a listagem pública antes do lançamento.
  return [TUTTI_SHIRT_TEASER, ...products.filter(p => p.id !== TUTTI_SHIRT_COMING_SOON_ID)];
}
