'use client'

import { enviarFormularioPublico } from '@/lib/actions'

const ESTADOS_BR = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
  'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
]

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '2rem' }}>
      <div style={{ fontSize: '.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: '#d97706', borderBottom: '2px solid #d97706', paddingBottom: '.4rem', marginBottom: '1rem' }}>
        {title}
      </div>
      {children}
    </div>
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>{children}</div>
}

function Field({ label, name, type = 'text', required, options, step, min }: {
  label: string; name: string; type?: string; required?: boolean; options?: string[]; step?: string; min?: string
}) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: '.82rem', fontWeight: 600, color: '#4A5568', marginBottom: '.4rem' }}>
        {label}{required && ' *'}
      </label>
      {options ? (
        <select name={name} required={required} style={{ width: '100%', padding: '.55rem .85rem', fontSize: '.875rem', border: '1px solid #CBD5E1', borderRadius: 8, background: '#fff', outline: 'none' }}>
          <option value="">Selecione...</option>
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : type === 'textarea' ? (
        <textarea name={name} rows={3} style={{ width: '100%', padding: '.55rem .85rem', fontSize: '.875rem', border: '1px solid #CBD5E1', borderRadius: 8, resize: 'vertical', outline: 'none' }} />
      ) : (
        <input name={name} type={type} required={required} step={step} min={min}
          style={{ width: '100%', padding: '.55rem .85rem', fontSize: '.875rem', border: '1px solid #CBD5E1', borderRadius: 8, outline: 'none' }} />
      )}
    </div>
  )
}


const CAMPOS_PESSOA = ['nome', 'cpf', 'rg', 'orgao', 'email', 'celular']

function CopiarBtn({ rotulo, de, para }: { rotulo: string; de: string; para: string }) {
  function copiar(e: React.MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form
    if (!form) return
    const faltando = CAMPOS_PESSOA.every(c => !(form.elements.namedItem(`${de}_${c}`) as HTMLInputElement | null)?.value)
    if (faltando) { alert('Preencha primeiro os dados da pessoa que será copiada.'); return }
    for (const c of CAMPOS_PESSOA) {
      const origem = form.elements.namedItem(`${de}_${c}`) as HTMLInputElement | null
      const destino = form.elements.namedItem(`${para}_${c}`) as HTMLInputElement | null
      if (origem && destino) destino.value = origem.value
    }
  }
  return (
    <button type="button" onClick={copiar}
      style={{ display: 'block', marginBottom: '.75rem', padding: '.45rem .9rem', background: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', borderRadius: 9999, fontSize: '.78rem', fontWeight: 700, cursor: 'pointer' }}>
      ⟳ {rotulo}
    </button>
  )
}

export default function FormularioPublico() {
  return (
    <div style={{ minHeight: '100vh', background: '#F0F2F5', padding: '2rem 1rem' }}>
      <div style={{ maxWidth: 800, margin: '0 auto' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <img
            src="/images/logo_azul.png"
            alt="Cidade Viva Education"
            style={{ height: 56, objectFit: 'contain', marginBottom: '1.5rem' }}
          />
          {/* Badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '.4rem',
            background: '#fff7ed', border: '1px solid #fed7aa',
            borderRadius: 9999, padding: '.3rem .9rem', marginBottom: '1rem',
            fontSize: '.7rem', fontWeight: 700, color: '#c2410c',
            textTransform: 'uppercase', letterSpacing: '.08em',
            fontFamily: 'var(--font-montserrat, sans-serif)',
          }}>
            ✦ Primeiro passo para uma parceria transformadora
          </div>
          <h1 style={{
            fontFamily: 'var(--font-cormorant, "Georgia", serif)',
            fontSize: 'clamp(1.8rem, 4vw, 2.6rem)',
            fontWeight: 700, color: '#0f172a', lineHeight: 1.15,
            marginBottom: '.75rem',
          }}>
            Inicie sua parceria com o<br />
            <span style={{ color: '#d97706' }}>Currículo Paideia</span>
          </h1>
          <p style={{
            color: '#475569', fontSize: '.95rem', lineHeight: 1.6,
            maxWidth: 520, margin: '0 auto',
            fontFamily: 'var(--font-inter, sans-serif)',
          }}>
            Preencha o formulário abaixo para que nossa equipe comercial entre em contato e apresente nossa proposta educacional personalizada para sua escola.
          </p>
        </div>

        <form action={enviarFormularioPublico}>
          <div style={{ background: '#fff', borderRadius: 16, padding: '2rem', boxShadow: '0 4px 6px rgba(0,0,0,.07)', marginBottom: '1.5rem' }}>

            <Section title="Responsável pelo Preenchimento">
              <Field label="Seu e-mail" name="email_responsavel" type="email" required />
            </Section>

            <Section title="Dados da Escola">
              <Row>
                <Field label="Nome da Escola" name="nome_escola" required />
                <Field label="CNPJ" name="cnpj" />
              </Row>
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderLeft: '4px solid #d97706', borderRadius: 8, padding: '.7rem .9rem', marginBottom: '1rem', fontSize: '.82rem', color: '#92400e', lineHeight: 1.5 }}>
                <strong>Sujeito à análise de crédito.</strong> As condições comerciais e a assinatura do contrato dependem da aprovação do crédito da escola, com base no CNPJ informado.
              </div>
              <Row>
                <div style={{ gridColumn: 'span 2' }}><Field label="Rua" name="rua" /></div>
                <Field label="Número" name="numero" />
              </Row>
              <Row>
                <Field label="Complemento" name="complemento" />
                <Field label="Bairro" name="bairro" />
                <Field label="CEP" name="cep" />
              </Row>
              <Row>
                <div style={{ gridColumn: 'span 2' }}><Field label="Cidade" name="cidade" /></div>
                <Field label="Estado (UF)" name="estado" options={ESTADOS_BR} />
              </Row>
            </Section>

            <Section title="Informações Acadêmicas">
              <Row>
                {[
                  ['infantil2_qtd',  'Infantil 2'],
                  ['infantil3_qtd',  'Infantil 3'],
                  ['infantil4_qtd',  'Infantil 4'],
                  ['infantil5_qtd',  'Infantil 5'],
                  ['fund1_ano1_qtd', '1º Ano Fund I'],
                  ['fund1_ano2_qtd', '2º Ano Fund I'],
                  ['fund1_ano3_qtd', '3º Ano Fund I'],
                  ['fund1_ano4_qtd', '4º Ano Fund I'],
                  ['fund1_ano5_qtd', '5º Ano Fund I'],
                ].map(([n,l]) => (
                  <div key={n}>
                    <label style={{ display: 'block', fontSize: '.82rem', fontWeight: 600, color: '#4A5568', marginBottom: '.4rem' }}>{l}</label>
                    <input name={n} type="number" min="0" defaultValue="0"
                      style={{ width: '100%', padding: '.55rem .85rem', fontSize: '.875rem', border: '1px solid #CBD5E1', borderRadius: 8 }} />
                  </div>
                ))}
              </Row>
              <Row>
                <Field label="Previsão início do ano letivo 2026" name="data_inicio_letivo" type="date" />
                <Field label="Previsão fim do ano letivo 2026" name="data_fim_letivo" type="date" />
                <Field label="Formato do ano letivo" name="formato_ano_letivo" options={['Bimestre','Trimestre']} />
              </Row>
              <Field label="Observações adicionais" name="observacoes" type="textarea" />
            </Section>

            <Section title="Informações Financeiras">
              <Row>
                <Field label="Ticket médio da mensalidade paga pelos alunos (R$)" name="ticket_medio_mensalidade" type="number" step="0.01" min="0" />
                <Field label="Valor médio investido atualmente no sistema de ensino utilizado (R$)" name="investimento_sistema_atual" type="number" step="0.01" min="0" />
              </Row>
            </Section>

            <Section title="Representante Legal">
              <p style={{ fontSize: '.8rem', color: '#64748b', margin: '0 0 1rem' }}>Todos os dados dos três representantes (legal, financeiro e pedagógico) são obrigatórios, porque são usados para elaborar o contrato. Se a mesma pessoa ocupa mais de uma função, use o botão de preenchimento automático.</p>
              <Row>
                <Field label="Nome" name="legal_nome" required />
                <Field label="CPF" name="legal_cpf" required />
                <Field label="RG" name="legal_rg" required />
                <Field label="Órgão Emissor" name="legal_orgao" required />
              </Row>
              <Row>
                <div style={{ gridColumn: 'span 2' }}><Field label="Rua" name="legal_rua" required /></div>
                <Field label="Número" name="legal_numero" required />
              </Row>
              <Row>
                <Field label="Complemento" name="legal_complemento" />
                <Field label="Bairro" name="legal_bairro" required />
                <Field label="Cidade" name="legal_cidade" required />
                <Field label="Estado" name="legal_estado" options={ESTADOS_BR} required />
                <Field label="CEP" name="legal_cep" required />
              </Row>
              <Row>
                <Field label="E-mail" name="legal_email" type="email" required />
                <Field label="Celular" name="legal_celular" required />
              </Row>
            </Section>

            <Section title="Representante Financeiro">
              <CopiarBtn rotulo="O representante financeiro é a mesma pessoa do representante legal" de="legal" para="fin" />
              <Row>
                <Field label="Nome" name="fin_nome" required />
                <Field label="CPF" name="fin_cpf" required />
                <Field label="RG" name="fin_rg" required />
                <Field label="Órgão Emissor" name="fin_orgao" required />
              </Row>
              <Row>
                <Field label="E-mail" name="fin_email" type="email" required />
                <Field label="Celular" name="fin_celular" required />
              </Row>
            </Section>

            <Section title="Representante Pedagógico">
              <CopiarBtn rotulo="O representante pedagógico é a mesma pessoa do representante legal" de="legal" para="ped" />
              <CopiarBtn rotulo="O representante pedagógico é a mesma pessoa do representante financeiro" de="fin" para="ped" />
              <Row>
                <Field label="Nome" name="ped_nome" required />
                <Field label="CPF" name="ped_cpf" required />
                <Field label="RG" name="ped_rg" required />
                <Field label="Órgão Emissor" name="ped_orgao" required />
              </Row>
              <Row>
                <Field label="E-mail" name="ped_email" type="email" required />
                <Field label="Celular" name="ped_celular" required />
              </Row>
            </Section>

            <button type="submit"
              style={{ width: '100%', padding: '.85rem', background: '#d97706', color: '#fff', fontWeight: 700, fontSize: '1rem', border: 'none', borderRadius: 9999, cursor: 'pointer', fontFamily: 'var(--font-montserrat, sans-serif)', letterSpacing: '.02em', boxShadow: '0 4px 14px rgba(217,119,6,.35)' }}>
              Enviar Formulário
            </button>
          </div>
        </form>

        <p style={{ textAlign: 'center', fontSize: '.75rem', color: '#718096' }}>
          Cidade Viva Education © {new Date().getFullYear()} · Após envio, nossa equipe entrará em contato.
        </p>
      </div>
    </div>
  )
}
