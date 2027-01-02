// Escolas que ainda não têm acordo 2027 na Eskolare e o motivo. Lista mantida à mão: atualizar a data e os itens a cada rodada.
import type { Pendencia } from './bi-vendas.ts'

export const PENDENCIAS_POSICAO = '01/01/2027'

export const PENDENCIAS: Pendencia[] = [
  { escola: 'Zoe, 1º ano', motivo: 'Será aberto por outro CNPJ. A equipe está confirmando internamente se existe o segundo contrato, com o aditivo desse CNPJ. O Infantil segue ativo no CNPJ atual.' },
  { escola: 'Sudoeste', motivo: 'Já tem acordo. A loja está sem vitrine 2027 e sem preço do 2º ano. O contrato dela indica “N/A” para 2027, a confirmar.' },
  { escola: 'Excelência', motivo: 'Não temos contrato dela para 2027.' },
  { escola: 'Logos School', motivo: 'O acordo B2B existe (74 alunos, R$ 92.900,00), porque há cópia do contrato. Está pendente, sem ativação, por causa de um impasse já comentado em e-mails anteriores.' },
  { escola: 'Pleroma, Primeiro o Reino, Anima, Grace, First Christian, Flechas, Verum, Livraria Escola Cristã de Curitiba, Cultura Cristã de Lauro de Freitas', motivo: 'Sem cadastro, contrato ou aditivo para lançar. Essas informações ainda não estão inseridas na plataforma de gestão.' },
]
