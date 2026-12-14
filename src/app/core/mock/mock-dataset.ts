import { GraphEdgeDto, GraphNodeDto, Properties } from '../graph.models';

/**
 * Jeu de données ENTIÈREMENT FICTIF utilisé par le backend simulé,
 * organisé selon les catégories vues dans Linkurious : Enterprise,
 * NssoEmployer, EstablishmentUnit, Person, Street, DuplicatePersonGroup,
 * EnterpriseIdentifier.
 *
 * Scénario : un dirigeant enchaîne des sociétés de construction qui font faillite
 * les unes après les autres (mêmes travailleurs, même dépôt), domiciliées dans une
 * même rue. Une fiche personne en double révèle un mandat caché. Une agence
 * d'intérim (OMNIFLEX INTERIM SA) occupe environ 2 400 travailleurs : c'est le
 * nœud à plusieurs milliers de liens, pour tester les gros volumes.
 *
 * Les n° d'entreprise et matricules sont volontairement invalides.
 */

/** Générateur pseudo-aléatoire déterministe : les mêmes données à chaque chargement. */
function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** N° d'entreprise au format belge, avec une clé modulo 97 volontairement fausse. */
function fakeEnterpriseNumber(base: number): string {
  const digits = String(base).padStart(8, '0');
  const validKey = 97 - (Number(digits) % 97);
  const all = digits + String((validKey + 1) % 100).padStart(2, '0');
  return `${all.slice(0, 4)}.${all.slice(4, 7)}.${all.slice(7)}`;
}

const fakeNssoNumber = (n: number) => `${String(1_150_000 + n * 7_331).padStart(7, '0')}-${String((n * 37) % 97).padStart(2, '0')}`;
const fakeUnitNumber = (n: number) => {
  const d = String(2_100_000_000 + n * 1_234_567);
  return `${d.slice(0, 1)}.${d.slice(1, 4)}.${d.slice(4, 7)}.${d.slice(7, 10)}`;
};

/** Agence d'intérim reliée à environ 2 400 travailleurs. */
export const HUB_ID = 'C17';
const HUB_WORKERS = 2400;
/** Dernier trimestre déclaré en DmfA dans les données fictives. */
const LAST_QUARTER = '2025-09-30';

export interface MockDataset {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
}

export function createMockDataset(): MockDataset {
  const random = seededRandom(20261214);
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];
  const nodes: GraphNodeDto[] = [];
  const edges: GraphEdgeDto[] = [];
  let edgeSeq = 0;

  const node = (id: string, categories: string[], properties: Properties) => nodes.push({ id, categories, properties });
  const link = (type: string, source: string, target: string, properties: Properties = {}) =>
    edges.push({ id: `L${String(++edgeSeq).padStart(5, '0')}`, type, source, target, properties });

  // ---------------------------------------------------------------- Entreprises (BCE) et employeurs (ONSS)
  const company = (
    id: string,
    name: string,
    legalForm: string,
    startDate: string,
    end: [string, string] | null,
    bceStatus: 'ACTIVE' | 'INACTIVE' | 'BANKRUPT',
    nssoStatus: 'ACTIVE' | 'INACTIVE' | 'CATEGORY_B' | null,
    nace: string,
    jointCommittee: string,
    declaredWorkers: number,
  ) => {
    const n = Number(id.slice(1));
    const enterpriseNumber = fakeEnterpriseNumber(7_130_000 + n * 7_919);
    node(id, nssoStatus ? ['Enterprise', 'NssoEmployer'] : ['Enterprise'], {
      name,
      enterpriseNumber,
      legalForm,
      bceStatus,
      startDate,
      endDate: end?.[0] ?? null,
      endReason: end?.[1] ?? null,
      nace,
      ...(nssoStatus
        ? { nssoNumber: fakeNssoNumber(n), nssoStatus, nssoRegistration: startDate, jointCommittee, declaredWorkers }
        : {}),
    });
    node(`I${id}`, ['EnterpriseIdentifier'], { value: `BE ${enterpriseNumber}`, kind: 'N° de TVA' });
    link('IDENTIFIANT', id, `I${id}`, { since: startDate });
  };

  const BUILD = '41.201 Construction générale de bâtiments résidentiels';
  company('C01', 'BÂTI-CONCEPT SRL', 'SRL', '2014-05-12', ['2017-09-28', 'Faillite'], 'BANKRUPT', 'INACTIVE', BUILD, '124', 14);
  company('C02', 'CONSTRUCT HORIZON SRL', 'SRL', '2017-10-03', ['2020-02-14', 'Faillite'], 'BANKRUPT', 'ACTIVE', BUILD, '124', 19);
  company('C03', "RÉNOV'EST SRL", 'SRL', '2020-03-02', ['2023-06-30', 'Faillite'], 'BANKRUPT', 'CATEGORY_B', '43.390 Autres travaux de finition', '124', 22);
  company('C04', 'NOVABOUW SRL', 'SRL', '2023-07-10', null, 'ACTIVE', 'CATEGORY_B', BUILD, '124', 26);
  company('C05', 'MD SERVICES SRL', 'SRL', '2018-01-15', null, 'ACTIVE', 'INACTIVE', '70.220 Conseil en gestion', '200', 0);
  company('C06', 'CLEARVIEW FACILITIES SA', 'SA', '2008-02-01', null, 'ACTIVE', 'ACTIVE', '81.100 Services combinés liés aux bâtiments', '121', 240);
  company('C07', 'ATELIER RENARD SRL', 'SRL', '2016-09-05', null, 'ACTIVE', 'ACTIVE', '43.320 Travaux de menuiserie', '124', 6);
  company('C08', 'TW SOUS-TRAITANCE SRL', 'SRL', '2017-04-20', null, 'ACTIVE', 'ACTIVE', '43.999 Autres travaux de construction spécialisés', '124', 3);
  company('C09', 'EURO DOMICIL SRL', 'SRL', '2011-11-11', null, 'ACTIVE', 'ACTIVE', '82.110 Services administratifs combinés de bureau', '200', 4);
  company('C10', 'ALTO TRADING SRL', 'SRL', '2015-06-01', ['2021-12-31', "Radiation d'office"], 'INACTIVE', 'INACTIVE', '46.900 Commerce de gros non spécialisé', '200', 0);
  company('C11', 'KAPPA LOGISTICS SRL', 'SRL', '2019-02-14', null, 'ACTIVE', 'ACTIVE', '49.410 Transports routiers de fret', '140', 12);
  company('C12', 'DELTA CLEAN SRL', 'SRL', '2021-09-01', null, 'ACTIVE', 'CATEGORY_B', '81.210 Nettoyage courant des bâtiments', '121', 17);
  company('C13', 'ORION INVEST SA', 'SA', '2018-03-30', null, 'ACTIVE', null, '64.200 Activités des sociétés holding', '', 0);
  company('C14', 'ZÉNITH BOUW SRL', 'SRL', '2016-01-20', ['2019-05-15', 'Faillite'], 'BANKRUPT', 'INACTIVE', BUILD, '124', 9);
  company('C15', 'GROUPE IMMO SABLON SA', 'SA', '2005-04-18', null, 'ACTIVE', 'ACTIVE', '68.100 Marchands de biens immobiliers', '200', 35);
  company('C16', 'LUMEN CONSULTING SRL', 'SRL', '2020-10-10', null, 'ACTIVE', 'ACTIVE', '70.220 Conseil en gestion', '200', 2);
  company(HUB_ID, 'OMNIFLEX INTERIM SA', 'SA', '2009-03-02', null, 'ACTIVE', 'ACTIVE', '78.200 Mise à disposition de personnel', '322', HUB_WORKERS);

  // ---------------------------------------------------------------- Personnes
  const person = (id: string, lastName: string, firstName: string, birthYear: number) =>
    node(id, ['Person'], { lastName, firstName, birthYear, personId: `P-${String(10_000 + nodes.length * 37).padStart(6, '0')}` });

  person('P01', 'DELVAUX', 'Marc', 1974);
  person('P01B', 'DELVEAUX', 'Marc', 1974);
  person('P02', 'LAMBERT', 'Sophie', 1981);
  person('P03', 'JANSSENS', 'Kevin', 1979);
  person('P04', 'RENARD', 'Lucie', 1986);
  person('P05', 'WOUTERS', 'Thomas', 1983);
  person('P06', 'DUBOIS', 'Nathalie', 1969);
  person('P07', 'DE SMET', 'Pieter', 1972);
  person('P08', 'MERTENS', 'Isabelle', 1977);
  person('P09', 'LEROY', 'Olivier', 1965);
  person('P10', 'MOREAU', 'Hélène', 1970);
  person('P11', 'VERHAEGEN', 'Joris', 1968);

  const workers: [string, string, number][] = [
    ['MARTIN', 'Julien', 1990],
    ['JACOBS', 'Sarah', 1993],
    ['EL AMRANI', 'Youssef', 1988],
    ['CLAES', 'Laura', 1995],
    ['PETIT', 'Antoine', 1991],
    ['WILLEMS', 'Emma', 1987],
    ['GOOSSENS', 'David', 1984],
    ['FERREIRA', 'Inès', 1996],
    ['DUPONT', 'Maxime', 1998],
    ['MAES', 'Lisa', 1994],
    ['CARVALHO', 'Rui', 1989],
    ['VERMEULEN', 'Bart', 1982],
    ['SIMON', 'Chloé', 1997],
    ['LEJEUNE', 'Adrien', 1992],
    ['OUALI', 'Fatima', 1990],
    ['PEETERS', 'Stijn', 1986],
    ['LAURENT', 'Manon', 1993],
    ['HERMANS', 'Grégory', 1980],
  ];
  /** Les travailleurs du scénario ont des ids P101 à P118. */
  const W = (n: number) => `P1${String(n).padStart(2, '0')}`;
  workers.forEach(([last, first, year], i) => person(W(i + 1), last, first, year));

  // ---------------------------------------------------------------- Doublons de personnes
  node('D01', ['DuplicatePersonGroup'], {
    label: 'DOUBLON DELVAUX MARC',
    criterion: 'Nom proche, même année de naissance, même adresse',
    records: 2,
  });
  link('DOUBLON', 'P01', 'D01', { similarity: 'Nom identique à 1 lettre près' });
  link('DOUBLON', 'P01B', 'D01', { similarity: 'Nom identique à 1 lettre près' });

  // ---------------------------------------------------------------- Mandats
  const mandate = (p: string, c: string, fn: string, startDate: string, endDate: string | null = null) =>
    link('MANDATAIRE', p, c, { function: fn, startDate, endDate });

  mandate('P01', 'C01', 'Gérant', '2014-05-12', '2017-09-28');
  mandate('P01', 'C02', 'Gérant', '2017-10-03', '2020-02-14');
  mandate('P01', 'C03', 'Administrateur', '2020-03-02', '2023-06-30');
  mandate('P01', 'C04', 'Gérant', '2023-07-10');
  mandate('P01', 'C05', 'Gérant', '2018-01-15');
  mandate('P01B', 'C14', 'Administrateur', '2016-01-20', '2019-05-15');
  mandate('P02', 'C02', 'Gérante', '2018-06-01', '2020-02-14');
  mandate('P02', 'C03', 'Gérante', '2020-03-02', '2023-06-30');
  mandate('P02', 'C12', 'Gérante', '2021-09-01');
  mandate('P03', 'C01', 'Administrateur', '2015-01-10', '2017-09-28');
  mandate('P03', 'C14', 'Gérant', '2016-01-20', '2019-05-15');
  mandate('P04', 'C07', 'Gérante', '2016-09-05');
  mandate('P05', 'C08', 'Gérant', '2017-04-20');
  mandate('P06', 'C09', 'Gérante', '2011-11-11');
  mandate('P06', 'C16', 'Administratrice', '2020-10-10');
  mandate('P07', 'C11', 'Gérant', '2019-02-14');
  mandate('P07', 'C13', 'Administrateur délégué', '2018-03-30');
  mandate('P08', 'C10', 'Gérante', '2015-06-01', '2021-12-31');
  mandate('P09', 'C06', 'Administrateur délégué', '2012-01-01');
  mandate('P10', 'C15', 'Administratrice déléguée', '2005-04-18');
  mandate('P11', HUB_ID, 'Administrateur délégué', '2009-03-02');

  // ---------------------------------------------------------------- Occupations DmfA : un lien par trimestre déclaré
  const quarterIndex = (iso: string) => Number(iso.slice(0, 4)) * 4 + Math.floor((Number(iso.slice(5, 7)) - 1) / 3);
  const lastQuarter = quarterIndex(LAST_QUARTER);
  const quarterLabel = (q: number) => `${Math.floor(q / 4)}-T${(q % 4) + 1}`;
  const occupation = (c: string, w: string, start: string, end: string | null, workerClass = 'Ouvrier') => {
    const to = Math.min(end ? quarterIndex(end) : lastQuarter, lastQuarter);
    for (let q = quarterIndex(start); q <= to; q++) {
      link('OCCUPATION', w, c, { quarter: quarterLabel(q), workerClass, days: 48 + Math.floor(random() * 18) });
    }
  };

  // Les mêmes travailleurs passent d'une société à la suivante après chaque faillite.
  const period: Record<string, [string, string | null]> = {
    C01: ['2015-03-02', '2017-09-28'],
    C02: ['2017-10-09', '2020-02-14'],
    C03: ['2020-03-09', '2023-06-30'],
    C04: ['2023-07-17', null],
  };
  const chain: [number, string[]][] = [
    [1, ['C01', 'C02', 'C03', 'C04']],
    [2, ['C02', 'C03', 'C04']],
    [3, ['C01', 'C02', 'C03', 'C04']],
    [4, ['C02', 'C03', 'C04']],
    [6, ['C01', 'C02', 'C03', 'C04']],
    [7, ['C03', 'C04']],
    [8, ['C02', 'C03', 'C04']],
  ];
  for (const [n, companies] of chain) {
    for (const c of companies) occupation(c, W(n), period[c][0], period[c][1]);
  }
  occupation('C03', W(5), '2020-03-09', '2023-06-30');
  occupation('C04', W(5), '2023-07-17', '2024-09-30');
  occupation('C04', W(9), '2025-02-03', null);
  occupation('C04', W(10), '2023-09-04', '2024-08-30', 'Employé');
  occupation('C12', W(10), '2024-09-02', null, 'Employé');
  occupation('C08', W(7), '2017-05-02', '2020-03-31');
  occupation('C08', W(11), '2018-01-08', null);
  occupation('C08', W(12), '2019-04-01', '2019-12-20');
  occupation('C11', W(12), '2020-01-06', null);
  occupation('C12', W(13), '2021-10-04', null);
  occupation('C12', W(14), '2022-01-03', null);
  occupation('C12', W(15), '2021-11-08', null);
  occupation('C02', W(16), '2017-10-09', '2019-08-30');
  occupation('C07', W(16), '2019-09-02', null);
  occupation('C01', W(17), '2015-06-01', '2016-12-30');
  occupation('C14', W(17), '2017-01-09', '2019-05-15');
  occupation('C07', W(17), '2019-06-03', null);
  occupation('C06', W(18), '2021-03-01', null, 'Employé');
  // Missions d'intérim : relient le scénario à l'agence OMNIFLEX.
  occupation(HUB_ID, W(3), '2023-01-02', '2023-06-30');
  occupation(HUB_ID, W(9), '2024-03-04', '2024-12-20');
  occupation(HUB_ID, W(12), '2019-01-07', '2019-03-29');

  // ---------------------------------------------------------------- Rues et adresses
  const street = (id: string, streetName: string, postalCode: string, municipality: string) =>
    node(id, ['Street'], { streetName, postalCode, municipality });
  const address = (entity: string, s: string, addressType: string, number: string, since: string) =>
    link('ADRESSE', entity, s, { addressType, number, since });

  street('S01', 'RUE DES BATELIERS', '1000', 'BRUXELLES');
  street('S02', 'CHAUSSÉE DE MONS', '1070', 'ANDERLECHT');
  street('S03', 'DRÈVE DES CHÂTAIGNIERS', '1410', 'WATERLOO');
  street('S04', 'RUE DU MOULIN', '5000', 'NAMUR');
  street('S05', 'AVENUE DE LA CLAIRIÈRE', '1170', 'WATERMAEL-BOITSFORT');
  street('S06', "RUE DE L'INDUSTRIE", '4000', 'LIÈGE');
  street('S07', 'INDUSTRIEWEG', '2800', 'MECHELEN');
  street('S08', 'KERKSTRAAT', '2000', 'ANTWERPEN');
  street('S09', 'RUE HAUTE', '1000', 'BRUXELLES');
  street('S10', "BOULEVARD DE L'EUROPE", '1300', 'WAVRE');
  street('S11', 'RUE DES TANNEURS', '1000', 'BRUXELLES');

  for (const c of ['C02', 'C03', 'C04', 'C05', 'C09', 'C10', 'C11', 'C12', 'C13', 'C14', 'C16']) {
    address(c, 'S01', 'Siège social', '24', String(nodes.find((n) => n.id === c)!.properties['startDate']));
  }
  address('C01', 'S03', 'Siège social', '9', '2014-05-12');
  address('C06', 'S05', 'Siège social', '15', '2008-02-01');
  address('C07', 'S06', 'Siège social', '7', '2016-09-05');
  address('C08', 'S07', 'Siège social', '40', '2017-04-20');
  address('C15', 'S10', 'Siège social', '120', '2005-04-18');
  address(HUB_ID, 'S11', 'Siège social', '58', '2009-03-02');
  address('P01', 'S03', 'Domicile', '9', '2009-04-01');
  address('P01B', 'S03', 'Domicile', '9', '2009-04-01');
  address('P02', 'S04', 'Domicile', '3', '2012-08-15');
  address('P03', 'S08', 'Domicile', '12', '2010-02-01');
  for (const n of [1, 4, 11, 14, 16]) address(W(n), 'S09', 'Domicile', '300', '2021-05-01');

  // ---------------------------------------------------------------- Unités d'établissement
  let unitSeq = 0;
  const unit = (id: string, c: string, name: string, activity: string, s: string, number: string, startDate: string) => {
    node(id, ['EstablishmentUnit'], { name, unitNumber: fakeUnitNumber(++unitSeq), activity, startDate, endDate: null });
    link('UNITE', c, id, { since: startDate });
    address(id, s, "Unité d'établissement", number, startDate);
  };
  unit('U01', 'C01', 'BÂTI-CONCEPT - DÉPÔT', 'Dépôt de matériaux', 'S02', '512', '2014-06-01');
  unit('U02', 'C02', 'CONSTRUCT HORIZON - DÉPÔT', 'Dépôt de matériaux', 'S02', '512', '2017-10-15');
  unit('U03', 'C03', "RÉNOV'EST - DÉPÔT", 'Dépôt de matériaux', 'S02', '512', '2020-03-15');
  unit('U04', 'C04', 'NOVABOUW - DÉPÔT', 'Dépôt de matériaux', 'S02', '512', '2023-07-20');
  unit('U05', 'C14', 'ZÉNITH BOUW - DÉPÔT', 'Dépôt de matériaux', 'S02', '512', '2016-02-01');
  unit('U06', 'C06', "CLEARVIEW - SIÈGE D'EXPLOITATION", 'Services aux bâtiments', 'S05', '15', '2008-02-01');
  unit('U07', 'C07', 'ATELIER RENARD', 'Menuiserie', 'S06', '7', '2016-09-05');
  unit('U08', 'C08', 'TW SOUS-TRAITANCE - BUREAU', 'Bureau', 'S07', '40', '2017-04-20');
  unit('U09', 'C11', 'KAPPA LOGISTICS - ENTREPÔT', 'Entrepôt', 'S07', '52', '2019-03-01');
  unit('U10', 'C12', 'DELTA CLEAN - LOCAL TECHNIQUE', 'Local technique', 'S09', '298', '2021-09-15');
  unit('U11', 'C15', 'GROUPE IMMO SABLON - BUREAUX', 'Bureaux', 'S10', '120', '2005-04-18');
  unit('U12', HUB_ID, 'OMNIFLEX - AGENCE BRUXELLES', "Agence d'intérim", 'S11', '58', '2009-03-02');
  unit('U13', HUB_ID, 'OMNIFLEX - AGENCE LIÈGE', "Agence d'intérim", 'S06', '88', '2014-09-01');

  // ---------------------------------------------------------------- Travailleurs intérimaires : le nœud à milliers de liens
  const FIRST = [
    'Adam', 'Alice', 'Amine', 'Anna', 'Arthur', 'Aya', 'Bram', 'Camille', 'Chloé', 'Daan', 'David', 'Elena', 'Elias',
    'Emma', 'Enzo', 'Eva', 'Fatou', 'Finn', 'Hanna', 'Hugo', 'Inès', 'Ismaël', 'Jade', 'Jan', 'Jonas', 'Julie', 'Kenza',
    'Lars', 'Léa', 'Liam', 'Lina', 'Louis', 'Lucas', 'Maria', 'Marie', 'Mathis', 'Mila', 'Mohamed', 'Nathan', 'Nina',
    'Noah', 'Nora', 'Olivia', 'Omar', 'Pablo', 'Paul', 'Rania', 'Robin', 'Romy', 'Sam', 'Sara', 'Simon', 'Sofia', 'Tom',
    'Victor', 'Wout', 'Yasmine', 'Zoé',
  ];
  const LAST = [
    'BAERT', 'BENALI', 'BOSMANS', 'CLAES', 'COLLARD', 'COPPENS', 'DE BACKER', 'DE CLERCQ', 'DE VOS', 'DEMIR', 'DIALLO',
    'DUBOIS', 'DUMONT', 'ESPOSITO', 'FONTAINE', 'GERARD', 'GOOSSENS', 'HENRY', 'HUBERT', 'IONESCU', 'JACOBS', 'JANSEN',
    'KOWALSKI', 'LAMBRECHTS', 'LECLERCQ', 'LEMAIRE', 'MAES', 'MARCHAL', 'MATHIEU', 'MERTENS', 'MICHIELS', 'NGUYEN',
    'NOWAK', 'PEETERS', 'PEREIRA', 'POPESCU', 'RENIER', 'ROSSI', 'SCHMITZ', 'SILVA', 'STEVENS', 'THIRY', 'VAN DAMME',
    'VANDENBERGHE', 'VERBEKE', 'WAUTERS', 'WOUTERS', 'YILMAZ',
  ];
  const firstHubQuarter = quarterIndex('2021-01-01');
  for (let i = 1; i <= HUB_WORKERS; i++) {
    const id = `H${String(i).padStart(4, '0')}`;
    node(id, ['Person'], {
      lastName: pick(LAST),
      firstName: pick(FIRST),
      birthYear: 1962 + Math.floor(random() * 42),
      personId: `P-${String(200_000 + i * 13).padStart(6, '0')}`,
    });
    const start = firstHubQuarter + Math.floor(random() * (lastQuarter - firstHubQuarter));
    const missions = 1 + Math.floor(random() * 4);
    const workerClass = random() < 0.7 ? 'Ouvrier' : 'Employé';
    for (let q = start; q < start + missions && q <= lastQuarter; q++) {
      link('OCCUPATION', id, HUB_ID, { quarter: quarterLabel(q), workerClass, days: 5 + Math.floor(random() * 55) });
    }
  }

  // Une fiche intérimaire en double d'un travailleur du scénario.
  const twin = nodes.find((n) => n.id === 'H0777')!;
  Object.assign(twin.properties, { lastName: 'CARVALHO', firstName: 'Rui', birthYear: 1989 });
  node('D02', ['DuplicatePersonGroup'], {
    label: 'DOUBLON CARVALHO RUI',
    criterion: 'Même nom, même année de naissance',
    records: 2,
  });
  link('DOUBLON', W(11), 'D02', { similarity: 'Nom et année de naissance identiques' });
  link('DOUBLON', 'H0777', 'D02', { similarity: 'Nom et année de naissance identiques' });

  return { nodes, edges };
}
