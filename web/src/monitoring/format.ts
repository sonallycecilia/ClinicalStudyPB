/** Data de calendário (AAAA-MM-DD, com ou sem hora) no formato brasileiro. */
export const formatDay = (value: string) => /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10).split('-').reverse().join('/') : value;

/** Percentual com uma casa decimal, no padrão brasileiro (RF21). */
export const formatRate = (value: number) => `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export const NO_INCLUDED_LABEL = 'Sem participantes incluídos';
