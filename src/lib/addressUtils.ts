// Hierarchical Address Normalization & Cascading Filter Utilities
// Supports UF > Município > Bairro > Logradouro > Detalhe (Complemento / CEP)

export const EMPTY_ADDRESS_KEY = '__EMPTY__';
export const EMPTY_ADDRESS_LABEL = 'Não informado';

export interface AddressOption {
  value: string;
  label: string;
  count: number;
  sublabel?: string;
}

export interface MemberAddressMeta {
  ufKey: string;
  ufCode: string;
  ufLabel: string;
  cityKey: string;
  cityId: string;
  cityLabel: string;
  bairroKey: string;
  bairroId: string;
  bairroLabel: string;
  logradouroKey: string;
  logradouroId: string;
  logradouroLabel: string;
  numero: string;
  complemento: string;
  cep: string;
  cepDigits: string;
  detailSearchNormalized: string;
  hasUf: boolean;
  hasCity: boolean;
  hasBairro: boolean;
  hasLogradouro: boolean;
}

export interface AddressFilterState {
  ufs: string[];
  cities: string[];
  bairros: string[];
  logradouros: string[];
  detailQuery: string;
}

interface BrazilianStateDef {
  code: string;
  name: string;
}

const BRAZILIAN_STATES: BrazilianStateDef[] = [
  { code: 'AC', name: 'Acre' },
  { code: 'AL', name: 'Alagoas' },
  { code: 'AP', name: 'Amapá' },
  { code: 'AM', name: 'Amazonas' },
  { code: 'BA', name: 'Bahia' },
  { code: 'CE', name: 'Ceará' },
  { code: 'DF', name: 'Distrito Federal' },
  { code: 'ES', name: 'Espírito Santo' },
  { code: 'GO', name: 'Goiás' },
  { code: 'MA', name: 'Maranhão' },
  { code: 'MT', name: 'Mato Grosso' },
  { code: 'MS', name: 'Mato Grosso do Sul' },
  { code: 'MG', name: 'Minas Gerais' },
  { code: 'PA', name: 'Pará' },
  { code: 'PB', name: 'Paraíba' },
  { code: 'PR', name: 'Paraná' },
  { code: 'PE', name: 'Pernambuco' },
  { code: 'PI', name: 'Piauí' },
  { code: 'RJ', name: 'Rio de Janeiro' },
  { code: 'RN', name: 'Rio Grande do Norte' },
  { code: 'RS', name: 'Rio Grande do Sul' },
  { code: 'RO', name: 'Rondônia' },
  { code: 'RR', name: 'Roraima' },
  { code: 'SC', name: 'Santa Catarina' },
  { code: 'SP', name: 'São Paulo' },
  { code: 'SE', name: 'Sergipe' },
  { code: 'TO', name: 'Tocantins' },
];

export const normalizeAddressText = (value: string | null | undefined): string => {
  if (!value) return '';
  return String(value)
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
};

const STATE_LOOKUP = new Map<string, BrazilianStateDef>();
BRAZILIAN_STATES.forEach((st) => {
  STATE_LOOKUP.set(st.code, st);
  STATE_LOOKUP.set(normalizeAddressText(st.name), st);
});

const UPPERCASE_TOKENS = new Set([
  'I', 'II', 'III', 'IV', 'V', 'VI',
  'DF', 'GO', 'MG', 'SP', 'RJ', 'ES', 'PA', 'BA', 'SC', 'PR', 'RS', 'CE', 'PE', 'MA', 'PI',
  'NB', 'RA', 'SHIN', 'SHIGS', 'SHIS', 'SHCES', 'SHA', 'SHVP', 'SQS', 'SQN', 'SQNW', 'SQSW',
  'SGAN', 'SGAS', 'SMPW', 'SMDB', 'SMLN', 'EPTG', 'EPNB', 'QNM', 'QNN', 'QNP', 'QNO', 'QNA',
  'QNB', 'QNC', 'QND', 'QNE', 'QNF', 'QNG', 'QNH', 'QNL', 'QSA', 'QSB', 'QSC', 'QSD', 'QSE',
  'QMS', 'QI', 'QE', 'QR', 'QN', 'QS', 'CSB', 'CSA', 'CNB', 'CNA', 'CNC', 'CND', 'SMT', 'EQS', 'EQN',
]);

const LOWERCASE_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos']);

const formatReadablePlaceName = (raw: string): string => {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  // If the string already has mixed casing, preserve its original formatting
  const hasLower = /[a-záàâãéêíóôõúç]/.test(cleaned);
  const hasUpper = /[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(cleaned);
  if (hasLower && hasUpper) {
    return cleaned;
  }

  return cleaned
    .toLowerCase()
    .split(' ')
    .map((word, idx) => {
      // Handle parenthesized tokens like "(taguatinga)" or "(águas"
      const match = word.match(/^([([{"']*)([^)\]}"']+)([)\]}"']*)$/);
      if (!match) return word;
      const [, prefix, core, suffix] = match;
      const coreUpper = core.toUpperCase();
      if (UPPERCASE_TOKENS.has(coreUpper)) {
        return `${prefix}${coreUpper}${suffix}`;
      }
      if (idx > 0 && !prefix && LOWERCASE_CONNECTORS.has(core)) {
        return `${prefix}${core}${suffix}`;
      }
      const capitalized = core.charAt(0).toUpperCase() + core.slice(1);
      return `${prefix}${capitalized}${suffix}`;
    })
    .join(' ');
};

const labelQualityScore = (raw: string): number => {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return -1;
  let score = 0;
  const hasLower = /[a-záàâãéêíóôõúç]/.test(cleaned);
  const hasUpper = /[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(cleaned);
  const hasAccent = /[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(cleaned);
  if (hasLower && hasUpper) score += 4;
  if (hasAccent) score += 2;
  return score;
};

const pickBestLabel = (
  existing: { label: string; score: number } | undefined,
  candidateRaw: string,
  formatFallback: boolean
): { label: string; score: number } => {
  const candidate = candidateRaw.trim().replace(/\s+/g, ' ');
  if (!candidate) return existing || { label: EMPTY_ADDRESS_LABEL, score: -1 };
  const formatted = formatFallback ? formatReadablePlaceName(candidate) : candidate;
  const score = labelQualityScore(candidate);
  if (!existing || score > existing.score) {
    return { label: formatted, score };
  }
  return existing;
};

export const canonicalizeUf = (rawUf: string | null | undefined): { key: string; code: string; label: string } => {
  const cleaned = (rawUf || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { key: EMPTY_ADDRESS_KEY, code: '', label: EMPTY_ADDRESS_LABEL };
  }
  const norm = normalizeAddressText(cleaned);
  const match = STATE_LOOKUP.get(norm);
  if (match) {
    return {
      key: match.code,
      code: match.code,
      label: `${match.code} - ${match.name}`,
    };
  }
  // Handle strings like "DF - Distrito Federal" or "Distrito Federal (DF)"
  const parenMatch = norm.match(/\b([A-Z]{2})\b/);
  if (parenMatch && STATE_LOOKUP.has(parenMatch[1])) {
    const st = STATE_LOOKUP.get(parenMatch[1])!;
    return {
      key: st.code,
      code: st.code,
      label: `${st.code} - ${st.name}`,
    };
  }
  return {
    key: norm,
    code: norm.slice(0, 4),
    label: formatReadablePlaceName(cleaned),
  };
};

export const makeCityId = (ufKey: string, cityKey: string): string => `${ufKey}::${cityKey}`;
export const makeBairroId = (ufKey: string, cityKey: string, bairroKey: string): string =>
  `${ufKey}::${cityKey}::${bairroKey}`;
export const makeLogradouroId = (
  ufKey: string,
  cityKey: string,
  bairroKey: string,
  logradouroKey: string
): string => `${ufKey}::${cityKey}::${bairroKey}::${logradouroKey}`;

export const extractParentUfFromCityId = (cityId: string): string => cityId.split('::')[0] || '';
export const extractParentCityIdFromBairroId = (bairroId: string): string => {
  const parts = bairroId.split('::');
  return parts.length >= 2 ? `${parts[0]}::${parts[1]}` : '';
};
export const extractParentBairroIdFromLogradouroId = (logradouroId: string): string => {
  const parts = logradouroId.split('::');
  return parts.length >= 3 ? `${parts[0]}::${parts[1]}::${parts[2]}` : '';
};

/**
 * Enriches an array of members with canonical, deduplicated hierarchical address metadata.
 * Ensures that inconsistent casing/whitespace (e.g. "Águas Claras" vs "ÁGUAS CLARAS")
 * shares a single canonical key and display label within each UF > Município > Bairro branch.
 */
export const enrichMembersWithAddress = <T extends Record<string, any>>(
  members: T[]
): Array<T & { _addr: MemberAddressMeta; uf: string }> => {
  // Pass 1: discover the cleanest display label for each composite node
  const cityLabels = new Map<string, { label: string; score: number }>();
  const bairroLabels = new Map<string, { label: string; score: number }>();
  const logradouroLabels = new Map<string, { label: string; score: number }>();

  const preliminary = members.map((m) => {
    const rawUf = m.uf || m.estado || '';
    const rawCity = (m.cidade || '').trim().replace(/\s+/g, ' ');
    const rawBairro = (m.bairro || '').trim().replace(/\s+/g, ' ');
    const rawLogradouro = (m.logradouro || '').trim().replace(/\s+/g, ' ');
    const rawNumero = (m.numero || '').toString().trim().replace(/\s+/g, ' ');
    const rawComplemento = (m.complemento || '').trim().replace(/\s+/g, ' ');
    const rawCep = (m.cep || '').toString().trim();

    const ufInfo = canonicalizeUf(rawUf);
    const cityKey = rawCity ? normalizeAddressText(rawCity) : EMPTY_ADDRESS_KEY;
    const bairroKey = rawBairro ? normalizeAddressText(rawBairro) : EMPTY_ADDRESS_KEY;
    const logradouroKey = rawLogradouro ? normalizeAddressText(rawLogradouro) : EMPTY_ADDRESS_KEY;

    const cityId = makeCityId(ufInfo.key, cityKey);
    const bairroId = makeBairroId(ufInfo.key, cityKey, bairroKey);
    const logradouroId = makeLogradouroId(ufInfo.key, cityKey, bairroKey, logradouroKey);

    if (cityKey !== EMPTY_ADDRESS_KEY) {
      cityLabels.set(cityId, pickBestLabel(cityLabels.get(cityId), rawCity, true));
    }
    if (bairroKey !== EMPTY_ADDRESS_KEY) {
      bairroLabels.set(bairroId, pickBestLabel(bairroLabels.get(bairroId), rawBairro, true));
    }
    if (logradouroKey !== EMPTY_ADDRESS_KEY) {
      logradouroLabels.set(logradouroId, pickBestLabel(logradouroLabels.get(logradouroId), rawLogradouro, false));
    }

    return {
      m,
      ufInfo,
      cityKey,
      cityId,
      bairroKey,
      bairroId,
      logradouroKey,
      logradouroId,
      rawNumero,
      rawComplemento,
      rawCep,
    };
  });

  // Pass 2: attach finalized metadata
  return preliminary.map(
    ({
      m,
      ufInfo,
      cityKey,
      cityId,
      bairroKey,
      bairroId,
      logradouroKey,
      logradouroId,
      rawNumero,
      rawComplemento,
      rawCep,
    }) => {
      const cityLabel =
        cityKey === EMPTY_ADDRESS_KEY ? EMPTY_ADDRESS_LABEL : cityLabels.get(cityId)?.label || EMPTY_ADDRESS_LABEL;
      const bairroLabel =
        bairroKey === EMPTY_ADDRESS_KEY ? EMPTY_ADDRESS_LABEL : bairroLabels.get(bairroId)?.label || EMPTY_ADDRESS_LABEL;
      const logradouroLabel =
        logradouroKey === EMPTY_ADDRESS_KEY
          ? EMPTY_ADDRESS_LABEL
          : logradouroLabels.get(logradouroId)?.label || EMPTY_ADDRESS_LABEL;

      const cepDigits = rawCep.replace(/\D/g, '');
      const detailSearchNormalized = normalizeAddressText(
        [logradouroKey !== EMPTY_ADDRESS_KEY ? logradouroLabel : '', rawNumero, rawComplemento, rawCep]
          .filter(Boolean)
          .join(' ')
      );

      const _addr: MemberAddressMeta = {
        ufKey: ufInfo.key,
        ufCode: ufInfo.code,
        ufLabel: ufInfo.label,
        cityKey,
        cityId,
        cityLabel,
        bairroKey,
        bairroId,
        bairroLabel,
        logradouroKey,
        logradouroId,
        logradouroLabel,
        numero: rawNumero,
        complemento: rawComplemento,
        cep: rawCep,
        cepDigits,
        detailSearchNormalized,
        hasUf: ufInfo.key !== EMPTY_ADDRESS_KEY,
        hasCity: cityKey !== EMPTY_ADDRESS_KEY,
        hasBairro: bairroKey !== EMPTY_ADDRESS_KEY,
        hasLogradouro: logradouroKey !== EMPTY_ADDRESS_KEY,
      };

      return {
        ...m,
        uf: m.uf || m.estado || '',
        _addr,
      };
    }
  );
};

const sortOptionsWithEmptyLast = (options: AddressOption[]): AddressOption[] =>
  options.sort((a, b) => {
    const aEmpty = a.value === EMPTY_ADDRESS_KEY || a.value.endsWith(`::${EMPTY_ADDRESS_KEY}`);
    const bEmpty = b.value === EMPTY_ADDRESS_KEY || b.value.endsWith(`::${EMPTY_ADDRESS_KEY}`);
    if (aEmpty && !bEmpty) return 1;
    if (!aEmpty && bEmpty) return -1;
    const labelCmp = a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' });
    if (labelCmp !== 0) return labelCmp;
    return (a.sublabel || '').localeCompare(b.sublabel || '', 'pt-BR', { sensitivity: 'base' });
  });

export const getUfOptions = (members: Array<{ _addr?: MemberAddressMeta }>): AddressOption[] => {
  const map = new Map<string, AddressOption>();
  members.forEach((m) => {
    const a = m._addr;
    if (!a) return;
    const existing = map.get(a.ufKey);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(a.ufKey, { value: a.ufKey, label: a.ufLabel, count: 1 });
    }
  });
  return sortOptionsWithEmptyLast(Array.from(map.values()));
};

export const getCityOptions = (
  members: Array<{ _addr?: MemberAddressMeta }>,
  selectedUfs: string[]
): AddressOption[] => {
  if (selectedUfs.length === 0) return [];
  const ufSet = new Set(selectedUfs);
  const showParentTag = selectedUfs.length > 1;
  const map = new Map<string, AddressOption>();

  members.forEach((m) => {
    const a = m._addr;
    if (!a || !ufSet.has(a.ufKey)) return;
    const existing = map.get(a.cityId);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(a.cityId, {
        value: a.cityId,
        label: a.cityLabel,
        count: 1,
        sublabel: showParentTag ? a.ufCode || a.ufLabel : undefined,
      });
    }
  });

  return sortOptionsWithEmptyLast(Array.from(map.values()));
};

export const getBairroOptions = (
  members: Array<{ _addr?: MemberAddressMeta }>,
  selectedUfs: string[],
  selectedCities: string[]
): AddressOption[] => {
  if (selectedUfs.length === 0 || selectedCities.length === 0) return [];
  const ufSet = new Set(selectedUfs);
  const citySet = new Set(selectedCities);
  const showParentTag = selectedCities.length > 1;
  const map = new Map<string, AddressOption>();

  members.forEach((m) => {
    const a = m._addr;
    if (!a || !ufSet.has(a.ufKey) || !citySet.has(a.cityId)) return;
    const existing = map.get(a.bairroId);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(a.bairroId, {
        value: a.bairroId,
        label: a.bairroLabel,
        count: 1,
        sublabel: showParentTag
          ? `${a.cityLabel}${a.ufCode ? ` · ${a.ufCode}` : ''}`
          : undefined,
      });
    }
  });

  return sortOptionsWithEmptyLast(Array.from(map.values()));
};

export const getLogradouroOptions = (
  members: Array<{ _addr?: MemberAddressMeta }>,
  selectedUfs: string[],
  selectedCities: string[],
  selectedBairros: string[]
): AddressOption[] => {
  if (selectedUfs.length === 0 || selectedCities.length === 0 || selectedBairros.length === 0) {
    return [];
  }
  const ufSet = new Set(selectedUfs);
  const citySet = new Set(selectedCities);
  const bairroSet = new Set(selectedBairros);
  const showParentTag = selectedBairros.length > 1;
  const map = new Map<string, AddressOption>();

  members.forEach((m) => {
    const a = m._addr;
    if (!a || !ufSet.has(a.ufKey) || !citySet.has(a.cityId) || !bairroSet.has(a.bairroId)) return;
    const existing = map.get(a.logradouroId);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(a.logradouroId, {
        value: a.logradouroId,
        label: a.logradouroLabel,
        count: 1,
        sublabel: showParentTag ? a.bairroLabel : undefined,
      });
    }
  });

  return sortOptionsWithEmptyLast(Array.from(map.values()));
};

export const matchesAddressFilters = (
  addr: MemberAddressMeta | undefined,
  filters: AddressFilterState
): boolean => {
  if (
    filters.ufs.length === 0 &&
    filters.cities.length === 0 &&
    filters.bairros.length === 0 &&
    filters.logradouros.length === 0 &&
    !filters.detailQuery.trim()
  ) {
    return true;
  }
  if (!addr) return false;

  if (filters.ufs.length > 0 && !filters.ufs.includes(addr.ufKey)) return false;
  if (filters.cities.length > 0 && !filters.cities.includes(addr.cityId)) return false;
  if (filters.bairros.length > 0 && !filters.bairros.includes(addr.bairroId)) return false;
  if (filters.logradouros.length > 0 && !filters.logradouros.includes(addr.logradouroId)) return false;

  const trimmedQuery = filters.detailQuery.trim();
  if (trimmedQuery) {
    const normQuery = normalizeAddressText(trimmedQuery);
    const digitsQuery = trimmedQuery.replace(/\D/g, '');
    const textMatch = addr.detailSearchNormalized.includes(normQuery);
    const cepMatch =
      digitsQuery.length >= 3 && addr.cepDigits.length > 0 && addr.cepDigits.includes(digitsQuery);
    if (!textMatch && !cepMatch) return false;
  }

  return true;
};
