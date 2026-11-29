/**
 * Example specialties per trait, keyed by the trait label without accents. The
 * wizard lists them under each skill that can take a specialty; the player may
 * still type any other one. Shared by Vampire V5, V3, V20 and Hunter sheets. The
 * same file lives in mobile/src/lib/specialty-suggestions.ts; keep both identical.
 */
const SUGGESTIONS: Record<string, string[]> = {
  // Skills and abilities.
  "academicos": ["História", "Filosofia", "Literatura", "Teologia", "Pesquisa", "Arqueologia"],
  "armas brancas": ["Facas", "Espadas", "Machados", "Estacas", "Bastões", "Armas improvisadas"],
  "armas de fogo": ["Pistolas", "Rifles", "Escopetas", "Tiro rápido", "Tiro de precisão", "Armeiro"],
  "atletismo": ["Corrida", "Escalada", "Natação", "Saltos", "Acrobacia", "Arremesso"],
  "briga": ["Agarrar", "Boxe", "Chutes", "Briga de rua", "Artes marciais", "Mordida"],
  "ciencia": ["Química", "Física", "Biologia", "Matemática", "Engenharia", "Astronomia"],
  "computador": ["Programação", "Invasão", "Redes", "Recuperação de dados"],
  "conducao": ["Perseguição", "Motocicletas", "Caminhões", "Fuga", "Carros de luxo", "Manobras"],
  "consciencia": ["Sobrenatural", "Emboscadas", "Instinto", "Perigo iminente"],
  "direito": ["Criminal", "Contratos", "Tributário", "Tribunais"],
  "empatia": ["Emoções", "Mentiras", "Motivações", "Personalidades"],
  "empatia com animais": ["Cães", "Cavalos", "Ratos", "Aves", "Treinamento"],
  "esportes": ["Corrida", "Escalada", "Natação", "Saltos", "Acrobacia", "Arremesso"],
  "esquiva": ["Tiros", "Golpes corpo a corpo", "Cobertura", "Rolamento"],
  "etiqueta": ["Camarilla", "Anarquistas", "Alta sociedade", "Negócios", "Corte do Príncipe", "Elísio"],
  "expressao": ["Poesia", "Oratória", "Escrita", "Atuação", "Música"],
  "financas": ["Contabilidade", "Bolsa de valores", "Lavagem de dinheiro", "Avaliação", "Criptomoedas"],
  "furtividade": ["Emboscada", "Disfarce", "Esconder-se", "Seguir alguém", "Movimento silencioso", "Multidões"],
  "intimidacao": ["Ameaças veladas", "Interrogatório", "Força bruta", "Encarar", "Coação"],
  "investigacao": ["Cena do crime", "Pesquisa", "Rastrear pessoas", "Forense", "Interrogatório"],
  "labia": ["Mentiras", "Lábia rápida", "Barganha", "Distração"],
  "ladroagem": ["Arrombar fechaduras", "Batedor de carteira", "Sistemas de segurança", "Ligação direta", "Cofres", "Falsificação"],
  "lideranca": ["Comando", "Inspirar", "Matilha", "Oratória", "Tática"],
  "linguistica": ["Latim", "Línguas mortas", "Dialetos", "Leitura labial"],
  "manha": ["Drogas", "Gangues", "Mercado negro", "Boatos", "Armas ilegais", "Vida noturna"],
  "medicina": ["Primeiros socorros", "Cirurgia", "Farmacologia", "Patologia", "Venenos", "Sangue"],
  "ocultismo": ["Ritos de sangue", "Fantasmas", "Lobisomens", "Feitiçaria", "Infernalismo", "Lendas de Caim"],
  "oficios": ["Carpintaria", "Mecânica", "Pintura", "Ferraria", "Eletrônica", "Costura"],
  "percepcao": ["Visão", "Audição", "Olfato", "Emboscadas", "Detalhes"],
  "performance": ["Canto", "Dança", "Atuação", "Instrumento musical", "Stand-up", "Poesia"],
  "persuasao": ["Negociação", "Sedução", "Barganha", "Retórica", "Vendas"],
  "politica": ["Camarilla", "Sabá", "Prefeitura", "Partidos", "Diplomacia"],
  "prontidao": ["Emboscadas", "Multidões", "Sobrenatural", "Ruídos"],
  "seguranca": ["Fechaduras", "Alarmes", "Cofres", "Câmeras"],
  "sobrevivencia": ["Rastreamento", "Floresta", "Esconderijos", "Caça", "Vida urbana", "Orientação"],
  "subterfugio": ["Mentiras", "Sedução", "Disfarce", "Cara de paisagem", "Desviar o assunto"],
  "tecnologia": ["Invasão", "Programação", "Redes", "Vigilância", "Recuperação de dados", "Eletrônica"],
  "trato com animais": ["Cães", "Gatos", "Ratos", "Cavalos", "Lobos", "Treinamento"],
  // Attributes (V3 and V20 take a specialty at 4 or more).
  "forca": ["Agarrar", "Erguer peso", "Golpes poderosos", "Quebrar coisas"],
  "destreza": ["Reflexos", "Mãos rápidas", "Equilíbrio", "Precisão"],
  "vigor": ["Resistência à dor", "Fôlego", "Teimosia", "Resistir a venenos"],
  "carisma": ["Lábia", "Primeiras impressões", "Presença de palco", "Inspirar"],
  "manipulacao": ["Persuasão", "Chantagem", "Seduzir", "Enganar"],
  "aparencia": ["Elegância", "Sedução", "Exótica", "Inocente"],
  "inteligencia": ["Pesquisa", "Lógica", "Memória", "Estratégia"],
  "raciocinio": ["Resposta rápida", "Emboscadas", "Improviso", "Tática"],
};

const normalize = (label: string) => label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Example specialties for a trait label, or an empty list when none is listed. */
export function specialtySuggestions(label: string): string[] {
  return SUGGESTIONS[normalize(label)] ?? [];
}
