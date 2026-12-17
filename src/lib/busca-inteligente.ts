// Busca inteligente: acha o que se parece com o que foi digitado, mesmo com erro de digitação, sem acento, letra trocada ou faltando.
// Exemplo: "coran" acha "Coram Deo"; "cristan sudoeste" acha "Cristã Sudoeste"; "imago dei" acha "IMAGO DEI".
// Sem dependências: roda no navegador e no servidor.

const cacheNorm = new Map<string, { texto: string; palavras: string[]; digitos: string }>()

// Letras que soam parecido viram a mesma (ph→f, y→i, ç→s, k→c...). Aplicado nos dois lados da comparação.
function foneticaBasica(s: string): string {
  return s
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'c').replace(/qu/g, 'q')
    .replace(/[kq]/g, 'c').replace(/y/g, 'i').replace(/w/g, 'v').replace(/[zx]/g, 's')
    .replace(/(.)\1+/g, '$1')            // letras dobradas
    .replace(/h/g, '')
}

export function normalizar(s: string): string {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9@]+/g, ' ').trim()
}

function preparar(texto: string) {
  let c = cacheNorm.get(texto)
  if (!c) {
    const n = normalizar(texto)
    c = { texto: n, palavras: n.split(' ').filter(Boolean), digitos: String(texto ?? '').replace(/\D/g, '') }
    if (cacheNorm.size > 20000) cacheNorm.clear()
    cacheNorm.set(texto, c)
  }
  return c
}

// Distância de edição (inserção, remoção, troca e troca de duas letras vizinhas), com teto para não gastar à toa.
function distancia(a: string, b: string, max: number): number {
  if (a === b) return 0
  const la = a.length, lb = b.length
  if (Math.abs(la - lb) > max) return max + 1
  let prev2: number[] = [], prev = Array.from({ length: lb + 1 }, (_, j) => j)
  for (let i = 1; i <= la; i++) {
    const cur = [i]
    let menor = i
    for (let j = 1; j <= lb; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + custo)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      cur[j] = v
      if (v < menor) menor = v
    }
    if (menor > max) return max + 1
    prev2 = prev; prev = cur
  }
  return prev[lb]
}

const tolerancia = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 8 ? 2 : 3)

// Nota de 0 a 1 de um termo digitado contra uma palavra do texto.
function notaPalavra(termo: string, palavra: string, tf: string, pf: string): number {
  if (palavra === termo) return 1
  if (palavra.startsWith(termo)) return 0.95
  if (palavra.includes(termo) && termo.length >= 3) return 0.8
  if (pf === tf) return 0.9                                          // só muda a grafia (ph/f, y/i, ç/s...)
  const tol = tolerancia(termo.length)
  if (tol === 0) return 0
  if (pf.startsWith(tf) && tf.length >= 3) return 0.88
  // erro de digitação: compara com a palavra inteira e com o começo dela do tamanho do que foi digitado ("coran" × "coram")
  const d1 = distancia(tf, pf, tol)
  const d2 = pf.length > tf.length ? distancia(tf, pf.slice(0, tf.length), tol) : tol + 1
  const d = Math.min(d1, d2)
  if (d > tol) return 0
  return Math.max(0.35, 0.8 - d * 0.18)
}

/** Nota da busca contra um texto (nome, cidade, CNPJ...). 0 = não combina. Todas as palavras digitadas precisam combinar. */
export function pontuar(texto: string, consulta: string): number {
  const q = normalizar(consulta)
  if (!q) return 1
  const t = preparar(texto)
  // só números e pontuação (CNPJ, telefone, "11.869.435"): compara pelos dígitos
  if (!/[a-z@]/.test(q)) { const d = String(consulta).replace(/\D/g, ''); return d.length >= 3 ? (t.digitos.includes(d) ? 1 : 0) : (t.texto.includes(q) ? 1 : 0) }
  if (t.texto.includes(q)) return 1 + (t.texto.startsWith(q) ? 0.2 : 0)
  const termos = q.split(' ').filter(Boolean)
  let soma = 0
  for (const termo of termos) {
    if (/^\d+$/.test(termo) && termo.length >= 3) {          // número (CNPJ, telefone): só casa por dígitos
      if (t.digitos.includes(termo)) { soma += 1; continue }
      return 0
    }
    let melhor = t.texto.includes(termo) && termo.length >= 2 ? 0.8 : 0
    if (melhor < 0.95) {
      const tf = foneticaBasica(termo)
      for (const p of t.palavras) {
        const n = notaPalavra(termo, p, tf, foneticaBasica(p))
        if (n > melhor) melhor = n
        if (melhor >= 1) break
      }
    }
    if (melhor === 0) return 0
    soma += melhor
  }
  return soma / termos.length
}

/** Filtra e ordena do mais parecido para o menos parecido. Busca vazia devolve tudo, na ordem original. */
export function filtrarBusca<T>(itens: T[], consulta: string, texto: (item: T) => string): T[] {
  if (!normalizar(consulta)) return itens
  const pontos: { item: T; nota: number; i: number }[] = []
  itens.forEach((item, i) => { const nota = pontuar(texto(item), consulta); if (nota > 0) pontos.push({ item, nota, i }) })
  pontos.sort((a, b) => b.nota - a.nota || a.i - b.i)
  return pontos.map(p => p.item)
}

/** Como filtrarBusca, mas se nada combinar com TODAS as palavras, aceita que falte uma (ou metade, com mais de 3 palavras).
 *  Ex.: "livraria escola crista de curitiba" acha "ESCOLA CRISTA DE CURITIBA LTDA". */
export function filtrarBuscaFlex<T>(itens: T[], consulta: string, texto: (item: T) => string): T[] {
  const exato = filtrarBusca(itens, consulta, texto)
  if (exato.length) return exato
  const termos = normalizar(consulta).split(' ').filter(t => t.length >= 2)
  if (termos.length < 2) return exato
  const minimo = Math.max(1, termos.length <= 3 ? termos.length - 1 : Math.ceil(termos.length / 2))
  const pontos: { item: T; n: number; soma: number; i: number }[] = []
  itens.forEach((item, i) => {
    const t = texto(item)
    let n = 0, soma = 0
    for (const termo of termos) { const p = pontuar(t, termo); if (p > 0) { n++; soma += p } }
    if (n >= minimo) pontos.push({ item, n, soma, i })
  })
  pontos.sort((a, b) => b.n - a.n || b.soma - a.soma || a.i - b.i)
  return pontos.map(p => p.item)
}

/** Só diz se combina (para filtros que já têm a própria ordem). */
export const combina = (texto: string, consulta: string) => pontuar(texto, consulta) > 0
