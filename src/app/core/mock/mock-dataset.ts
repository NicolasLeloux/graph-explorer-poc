import { GraphEdgeDto, GraphNodeDto, Properties } from '../graph.models';

/**
 * Jeu de données ENTIÈREMENT FICTIF utilisé par le backend simulé.
 *
 * Scénario : un dirigeant enchaîne des sociétés de construction qui font faillite
 * les unes après les autres (mêmes travailleurs, même dépôt, même téléphone),
 * domiciliées dans un centre de domiciliation partagé, avec des flux financiers
 * qui remontent vers une société de gestion et un compte à l'étranger.
 *
 * Les n° d'entreprise et IBAN sont volontairement invalides (clés de contrôle fausses).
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

export interface MockDataset {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
}

export function createMockDataset(): MockDataset {
  const random = seededRandom(20261214);
  const nodes: GraphNodeDto[] = [];
  const edges: GraphEdgeDto[] = [];
  let edgeSeq = 0;

  const node = (id: string, type: string, properties: Properties) =>
    nodes.push({ id, type, properties });

  const link = (type: string, source: string, target: string, properties: Properties = {}) =>
    edges.push({ id: `L${String(++edgeSeq).padStart(4, '0')}`, type, source, target, properties });

  // ---------------------------------------------------------------- Entreprises
  const company = (
    id: string,
    name: string,
    legalForm: string,
    creationDate: string,
    endDate: string | null,
    situation: string,
    riskScore: number,
    nace: string,
    jointCommittee: string,
    declaredWorkers: number,
  ) =>
    node(id, 'ENTREPRISE', {
      name,
      enterpriseNumber: fakeEnterpriseNumber(7_130_000 + Number(id.slice(1)) * 7_919),
      legalForm,
      creationDate,
      endDate,
      situation,
      riskScore,
      nace,
      jointCommittee,
      declaredWorkers,
    });

  const CONSTRUCTION = '41.201 Construction générale de bâtiments résidentiels';
  company(
    'C01',
    'Bâti-Concept SRL',
    'SRL',
    '2014-05-12',
    '2017-09-28',
    'FAILLITE',
    74,
    CONSTRUCTION,
    '124 (construction)',
    14,
  );
  company(
    'C02',
    'Construct Horizon SRL',
    'SRL',
    '2017-10-03',
    '2020-02-14',
    'FAILLITE',
    81,
    CONSTRUCTION,
    '124 (construction)',
    19,
  );
  company(
    'C03',
    "Rénov'Est SRL",
    'SRL',
    '2020-03-02',
    '2023-06-30',
    'FAILLITE',
    86,
    '43.390 Autres travaux de finition',
    '124 (construction)',
    22,
  );
  company(
    'C04',
    'Novabouw SRL',
    'SRL',
    '2023-07-10',
    null,
    'SIGNALE',
    93,
    CONSTRUCTION,
    '124 (construction)',
    26,
  );
  company(
    'C05',
    'MD Services SRL',
    'SRL',
    '2018-01-15',
    null,
    'SURVEILLANCE',
    68,
    '70.220 Conseil en gestion',
    '200 (employés)',
    1,
  );
  company(
    'C06',
    'Clearview Facilities SA',
    'SA',
    '2008-02-01',
    null,
    'ACTIF',
    14,
    '81.100 Services combinés liés aux bâtiments',
    '121 (nettoyage)',
    240,
  );
  company(
    'C07',
    'Atelier Renard SRL',
    'SRL',
    '2016-09-05',
    null,
    'ACTIF',
    9,
    '43.320 Travaux de menuiserie',
    '124 (construction)',
    6,
  );
  company(
    'C08',
    'TW Sous-Traitance SRL',
    'SRL',
    '2017-04-20',
    null,
    'SURVEILLANCE',
    64,
    '43.999 Autres travaux de construction spécialisés',
    '124 (construction)',
    3,
  );
  company(
    'C09',
    'Euro Domicil SRL',
    'SRL',
    '2011-11-11',
    null,
    'ACTIF',
    27,
    '82.110 Services administratifs combinés de bureau',
    '200 (employés)',
    4,
  );
  company(
    'C10',
    'Alto Trading SRL',
    'SRL',
    '2015-06-01',
    '2021-12-31',
    'INACTIF',
    40,
    '46.900 Commerce de gros non spécialisé',
    '200 (employés)',
    0,
  );
  company(
    'C11',
    'Kappa Logistics SRL',
    'SRL',
    '2019-02-14',
    null,
    'ACTIF',
    33,
    '49.410 Transports routiers de fret',
    '140 (transport)',
    12,
  );
  company(
    'C12',
    'Delta Clean SRL',
    'SRL',
    '2021-09-01',
    null,
    'SIGNALE',
    79,
    '81.210 Nettoyage courant des bâtiments',
    '121 (nettoyage)',
    17,
  );
  company(
    'C13',
    'Orion Invest SA',
    'SA',
    '2018-03-30',
    null,
    'SURVEILLANCE',
    58,
    '64.200 Activités des sociétés holding',
    '200 (employés)',
    0,
  );
  company(
    'C14',
    'Zénith Bouw SRL',
    'SRL',
    '2016-01-20',
    '2019-05-15',
    'FAILLITE',
    72,
    CONSTRUCTION,
    '124 (construction)',
    9,
  );
  company(
    'C15',
    'Groupe Immo Sablon SA',
    'SA',
    '2005-04-18',
    null,
    'ACTIF',
    11,
    '68.100 Marchands de biens immobiliers',
    '200 (employés)',
    35,
  );
  company(
    'C16',
    'Lumen Consulting SRL',
    'SRL',
    '2020-10-10',
    null,
    'ACTIF',
    19,
    '70.220 Conseil en gestion',
    '200 (employés)',
    2,
  );

  // ---------------------------------------------------------------- Personnes
  const person = (
    id: string,
    firstName: string,
    lastName: string,
    birthYear: number,
    quality: string,
    situation: string,
    riskScore: number,
  ) =>
    node(id, 'PERSONNE', {
      firstName,
      lastName,
      personId: `P-${String(1000 + Number(id.slice(1)) * 37).padStart(5, '0')}`,
      birthYear,
      quality,
      situation,
      riskScore,
    });

  person('P01', 'Marc', 'Delvaux', 1974, 'Dirigeant', 'SIGNALE', 88);
  person('P02', 'Sophie', 'Lambert', 1981, 'Dirigeante', 'SURVEILLANCE', 67);
  person('P03', 'Kevin', 'Janssens', 1979, 'Dirigeant', 'SURVEILLANCE', 59);
  person('P04', 'Lucie', 'Renard', 1986, 'Dirigeante', 'ACTIF', 9);
  person('P05', 'Thomas', 'Wouters', 1983, 'Dirigeant', 'SURVEILLANCE', 62);
  person('P06', 'Nathalie', 'Dubois', 1969, 'Dirigeante', 'ACTIF', 22);
  person('P07', 'Pieter', 'De Smet', 1972, 'Dirigeant', 'ACTIF', 31);
  person('P08', 'Isabelle', 'Mertens', 1977, 'Dirigeante', 'ACTIF', 18);
  person('P09', 'Olivier', 'Leroy', 1965, 'Dirigeant', 'ACTIF', 6);
  person('P10', 'Hélène', 'Moreau', 1970, 'Dirigeante', 'ACTIF', 5);

  const workers: [string, string, string, number][] = [
    ['W01', 'Julien', 'Martin', 1990],
    ['W02', 'Sarah', 'Jacobs', 1993],
    ['W03', 'Youssef', 'El Amrani', 1988],
    ['W04', 'Laura', 'Claes', 1995],
    ['W05', 'Antoine', 'Petit', 1991],
    ['W06', 'Emma', 'Willems', 1987],
    ['W07', 'David', 'Goossens', 1984],
    ['W08', 'Inès', 'Ferreira', 1996],
    ['W09', 'Maxime', 'Dupont', 1998],
    ['W10', 'Lisa', 'Maes', 1994],
    ['W11', 'Rui', 'Carvalho', 1989],
    ['W12', 'Bart', 'Vermeulen', 1982],
    ['W13', 'Chloé', 'Simon', 1997],
    ['W14', 'Adrien', 'Lejeune', 1992],
    ['W15', 'Fatima', 'Ouali', 1990],
    ['W16', 'Stijn', 'Peeters', 1986],
    ['W17', 'Manon', 'Laurent', 1993],
    ['W18', 'Grégory', 'Hermans', 1980],
  ];
  for (const [id, first, last, year] of workers) {
    person(
      id.replace('W', 'P1'),
      first,
      last,
      year,
      'Travailleur',
      'ACTIF',
      5 + Math.round(random() * 20),
    );
  }
  /** Les travailleurs ont des ids P1xx (W01 -> P101). */
  const W = (n: number) => `P1${String(n).padStart(2, '0')}`;

  // ---------------------------------------------------------------- Adresses
  const address = (
    id: string,
    street: string,
    postalCode: string,
    municipality: string,
    addressType: string,
    situation: string,
    riskScore: number,
  ) => node(id, 'ADRESSE', { street, postalCode, municipality, addressType, situation, riskScore });

  address(
    'A01',
    'Rue des Bateliers 24',
    '1000',
    'Bruxelles',
    'Centre de domiciliation',
    'SURVEILLANCE',
    71,
  );
  address(
    'A02',
    'Chaussée de Mons 512',
    '1070',
    'Anderlecht',
    "Dépôt / siège d'exploitation",
    'SIGNALE',
    77,
  );
  address('A03', 'Drève des Châtaigniers 9', '1410', 'Waterloo', 'Résidentielle', 'ACTIF', 20);
  address('A04', 'Rue du Moulin 3', '5000', 'Namur', 'Résidentielle', 'ACTIF', 12);
  address('A05', 'Avenue de la Clairière 15', '1170', 'Watermael-Boitsfort', 'Bureaux', 'ACTIF', 5);
  address('A06', "Rue de l'Industrie 7", '4000', 'Liège', 'Atelier', 'ACTIF', 4);
  address('A07', 'Industrieweg 40', '2800', 'Mechelen', 'Bureaux', 'ACTIF', 30);
  address('A08', 'Kerkstraat 12', '2000', 'Antwerpen', 'Résidentielle', 'ACTIF', 10);
  address(
    'A09',
    'Rue Haute 300',
    '1000',
    'Bruxelles',
    'Résidentielle (suroccupation)',
    'SURVEILLANCE',
    63,
  );
  address('A10', "Boulevard de l'Europe 120", '1300', 'Wavre', 'Bureaux', 'ACTIF', 3);

  // ---------------------------------------------------------------- Comptes
  const account = (
    id: string,
    iban: string,
    bank: string,
    openingDate: string,
    closingDate: string | null,
    situation: string,
    riskScore: number,
  ) => node(id, 'COMPTE', { iban, bank, openingDate, closingDate, situation, riskScore });

  account('B01', 'BE00 0631 0000 4401', 'Banque Alpha', '2023-07-20', null, 'SIGNALE', 90);
  account('B02', 'BE00 0631 0000 1802', 'Banque Alpha', '2018-02-01', null, 'SURVEILLANCE', 70);
  account('B03', 'BE00 0880 0000 7403', 'Banque Beta', '2002-06-12', null, 'SURVEILLANCE', 61);
  account('B04', 'BE00 0730 0000 2004', 'Banque Gamma', '2020-03-10', '2023-07-31', 'INACTIF', 72);
  account('B05', 'BE00 0730 0000 1705', 'Banque Gamma', '2017-10-15', '2020-03-15', 'INACTIF', 69);
  account('B06', 'BE00 0910 0000 1706', 'Banque Delta', '2017-05-02', null, 'SURVEILLANCE', 74);
  account('B07', 'BE00 0880 0000 0807', 'Banque Beta', '2008-02-15', null, 'ACTIF', 6);
  account('B08', 'BE00 0631 0000 0508', 'Banque Alpha', '2005-05-02', null, 'ACTIF', 4);
  account('B09', 'BE00 0910 0000 8109', 'Banque Delta', '2009-09-01', null, 'ACTIF', 35);
  account(
    'B10',
    'LU00 0019 0000 0010',
    'Banque Epsilon (Luxembourg)',
    '2018-04-12',
    null,
    'SIGNALE',
    84,
  );
  account('B11', 'BE00 0730 0000 1411', 'Banque Gamma', '2016-02-01', '2019-06-01', 'INACTIF', 60);
  account('B12', 'BE00 0880 0000 1412', 'Banque Beta', '2014-05-20', '2017-10-10', 'INACTIF', 58);

  // ---------------------------------------------------------------- Téléphones
  node('T01', 'TELEPHONE', {
    number: '+32 400 11 22 33',
    lineType: 'Mobile',
    situation: 'SIGNALE',
    riskScore: 82,
  });
  node('T02', 'TELEPHONE', {
    number: '+32 2 000 45 67',
    lineType: 'Fixe',
    situation: 'ACTIF',
    riskScore: 15,
  });
  node('T03', 'TELEPHONE', {
    number: '+32 400 98 76 54',
    lineType: 'Mobile',
    situation: 'SURVEILLANCE',
    riskScore: 55,
  });

  // ---------------------------------------------------------------- Mandats
  const manages = (
    p: string,
    c: string,
    role: string,
    startDate: string,
    endDate: string | null = null,
  ) => link('DIRIGE', p, c, { role, startDate, endDate });

  manages('P01', 'C01', 'Gérant', '2014-05-12', '2017-09-28');
  manages('P01', 'C02', 'Gérant', '2017-10-03', '2020-02-14');
  manages('P01', 'C03', 'Administrateur', '2020-03-02', '2023-06-30');
  manages('P01', 'C04', 'Gérant', '2023-07-10');
  manages('P01', 'C05', 'Gérant', '2018-01-15');
  manages('P02', 'C02', 'Gérante', '2018-06-01', '2020-02-14');
  manages('P02', 'C03', 'Gérante', '2020-03-02', '2023-06-30');
  manages('P02', 'C12', 'Gérante', '2021-09-01');
  manages('P03', 'C01', 'Administrateur', '2015-01-10', '2017-09-28');
  manages('P03', 'C14', 'Gérant', '2016-01-20', '2019-05-15');
  manages('P04', 'C07', 'Gérante', '2016-09-05');
  manages('P05', 'C08', 'Gérant', '2017-04-20');
  manages('P06', 'C09', 'Gérante', '2011-11-11');
  manages('P06', 'C16', 'Administratrice', '2020-10-10');
  manages('P07', 'C11', 'Gérant', '2019-02-14');
  manages('P07', 'C13', 'Administrateur délégué', '2018-03-30');
  manages('P08', 'C10', 'Gérante', '2015-06-01', '2021-12-31');
  manages('P09', 'C06', 'Administrateur délégué', '2012-01-01');
  manages('P10', 'C15', 'Administratrice déléguée', '2005-04-18');

  // ---------------------------------------------------------------- Emplois
  const job = (
    c: string,
    w: string,
    contractType: string,
    startDate: string,
    endDate: string | null = null,
    occupation = 'Ouvrier',
  ) => link('EMPLOIE', c, w, { contractType, occupation, startDate, endDate });

  // Les mêmes travailleurs passent d'une société à la suivante après chaque faillite.
  const chain: [number, string[]][] = [
    [1, ['C01', 'C02', 'C03', 'C04']],
    [2, ['C02', 'C03', 'C04']],
    [3, ['C01', 'C02', 'C03']],
    [4, ['C02', 'C03', 'C04']],
    [6, ['C01', 'C02', 'C03', 'C04']],
    [7, ['C03', 'C04']],
    [8, ['C02', 'C03', 'C04']],
  ];
  const period: Record<string, [string, string | null]> = {
    C01: ['2015-03-02', '2017-09-28'],
    C02: ['2017-10-09', '2020-02-14'],
    C03: ['2020-03-09', '2023-06-30'],
    C04: ['2023-07-17', null],
  };
  for (const [n, companies] of chain) {
    for (const c of companies) {
      const [start, end] = period[c];
      job(c, W(n), 'CDI', start, end);
    }
  }
  // Contrats successifs avec la même société : plusieurs liens entre deux nœuds.
  job('C04', W(3), 'CDD', '2023-07-17', '2023-12-22');
  job('C04', W(3), 'CDD', '2024-01-08', '2024-06-28');
  job('C04', W(3), 'CDI', '2024-07-01');
  job('C03', W(5), 'CDD', '2020-03-09', '2020-12-31');
  job('C03', W(5), 'CDD', '2021-02-01', '2021-07-30');
  job('C03', W(5), 'CDI', '2021-08-02', '2023-06-30');
  job('C04', W(5), 'CDD', '2023-07-17', '2024-01-31');
  job('C04', W(5), 'CDD', '2024-02-05', '2024-09-30');
  job('C04', W(9), 'Intérim', '2024-03-04', '2024-05-31');
  job('C04', W(9), 'Intérim', '2024-09-02', '2024-12-20');
  job('C04', W(9), 'CDD', '2025-02-03');
  job('C04', W(10), 'CDD', '2023-09-04', '2024-08-30', 'Employée');
  job('C12', W(10), 'CDI', '2024-09-02', null, 'Employée');
  job('C08', W(7), 'CDI', '2017-05-02', '2020-03-31');
  job('C08', W(11), 'CDI', '2018-01-08');
  job('C08', W(12), 'CDD', '2019-04-01', '2019-12-20');
  job('C11', W(12), 'CDI', '2020-01-06', null, 'Chauffeur');
  job('C12', W(13), 'CDI', '2021-10-04', null, 'Technicienne de surface');
  job('C12', W(14), 'CDD', '2022-01-03', '2022-06-30', 'Technicien de surface');
  job('C12', W(14), 'CDI', '2022-07-01', null, 'Technicien de surface');
  job('C12', W(15), 'CDI', '2021-11-08', null, 'Technicienne de surface');
  job('C02', W(16), 'CDI', '2017-10-09', '2019-08-30');
  job('C07', W(16), 'CDI', '2019-09-02', null, 'Menuisier');
  job('C01', W(17), 'CDI', '2015-06-01', '2016-12-30');
  job('C14', W(17), 'CDI', '2017-01-09', '2019-05-15');
  job('C07', W(17), 'CDI', '2019-06-03', null, 'Menuisière');
  job('C06', W(18), 'CDI', '2012-03-01', null, 'Responsable technique');

  // ---------------------------------------------------------------- Adresses
  const located = (entity: string, a: string, addressType: string, since: string) =>
    link('SIEGE', entity, a, { addressType, since });

  located('C01', 'A03', 'Siège social', '2014-05-12');
  located('C01', 'A02', "Siège d'exploitation", '2014-05-12');
  located('C02', 'A01', 'Siège social', '2017-10-03');
  located('C02', 'A02', "Siège d'exploitation", '2017-10-03');
  located('C03', 'A01', 'Siège social', '2020-03-02');
  located('C03', 'A02', "Siège d'exploitation", '2020-03-02');
  located('C04', 'A01', 'Siège social', '2023-07-10');
  located('C04', 'A02', "Siège d'exploitation", '2023-07-10');
  located('C05', 'A01', 'Siège social', '2018-01-15');
  located('C06', 'A05', 'Siège social', '2008-02-01');
  located('C07', 'A06', 'Siège social', '2016-09-05');
  located('C08', 'A07', 'Siège social', '2017-04-20');
  located('C09', 'A01', 'Siège social', '2011-11-11');
  located('C10', 'A01', 'Siège social', '2015-06-01');
  located('C11', 'A01', 'Siège social', '2019-02-14');
  located('C12', 'A01', 'Siège social', '2021-09-01');
  located('C13', 'A01', 'Siège social', '2018-03-30');
  located('C14', 'A01', 'Siège social', '2016-01-20');
  located('C14', 'A02', "Siège d'exploitation", '2016-01-20');
  located('C15', 'A10', 'Siège social', '2005-04-18');
  located('C16', 'A01', 'Siège social', '2020-10-10');
  located('P01', 'A03', 'Domicile', '2009-04-01');
  located('P02', 'A04', 'Domicile', '2012-08-15');
  located('P03', 'A08', 'Domicile', '2010-02-01');
  for (const n of [1, 4, 11, 14, 16]) {
    located(W(n), 'A09', 'Domicile', '2021-05-01');
  }

  // ---------------------------------------------------------------- Titulaires
  const holds = (entity: string, b: string, role: string, since: string) =>
    link('TITULAIRE', entity, b, { role, since });

  holds('C04', 'B01', 'Titulaire', '2023-07-20');
  holds('P01', 'B01', 'Mandataire', '2023-07-20');
  holds('C05', 'B02', 'Titulaire', '2018-02-01');
  holds('P01', 'B02', 'Mandataire', '2018-02-01');
  holds('P01', 'B03', 'Titulaire', '2002-06-12');
  holds('C03', 'B04', 'Titulaire', '2020-03-10');
  holds('C02', 'B05', 'Titulaire', '2017-10-15');
  holds('C08', 'B06', 'Titulaire', '2017-05-02');
  holds('C06', 'B07', 'Titulaire', '2008-02-15');
  holds('C15', 'B08', 'Titulaire', '2005-05-02');
  holds('P02', 'B09', 'Titulaire', '2009-09-01');
  holds('C13', 'B10', 'Titulaire', '2018-04-12');
  holds('C14', 'B11', 'Titulaire', '2016-02-01');
  holds('C01', 'B12', 'Titulaire', '2014-05-20');

  // ---------------------------------------------------------------- Téléphones
  const uses = (entity: string, t: string, since: string) => link('UTILISE', entity, t, { since });
  for (const c of ['C01', 'C02', 'C03', 'C04']) uses(c, 'T01', period[c][0]);
  uses('P01', 'T01', '2013-01-01');
  for (const c of ['C09', 'C11', 'C13', 'C16']) uses(c, 'T02', '2019-01-01');
  uses('P02', 'T03', '2016-03-01');
  uses('C12', 'T03', '2021-09-01');
  uses('C05', 'T03', '2018-01-15');

  // ---------------------------------------------------------------- Virements
  const day = 86_400_000;
  const transfers = (
    from: string,
    to: string,
    count: number,
    start: string,
    end: string,
    min: number,
    max: number,
    reference: (i: number) => string,
  ) => {
    const t0 = Date.parse(start);
    const t1 = Date.parse(end);
    const dates = Array.from(
      { length: count },
      () => t0 + Math.floor(random() * ((t1 - t0) / day)) * day,
    ).sort((a, b) => a - b);
    dates.forEach((d, i) => {
      const amount = Math.round((min + random() * (max - min)) / 50) * 50;
      link('VIREMENT', from, to, {
        date: new Date(d).toISOString().slice(0, 10),
        amount,
        reference: reference(i + 1),
      });
    });
  };

  const invoice = (prefix: string) => (i: number) => `Facture ${prefix}-${String(100 + i * 7)}`;
  transfers('B07', 'B01', 6, '2023-09-01', '2025-10-31', 18_000, 65_000, invoice('NB'));
  transfers('B08', 'B05', 4, '2018-02-01', '2019-12-15', 25_000, 90_000, invoice('CH'));
  transfers('B08', 'B04', 5, '2020-05-01', '2023-05-31', 20_000, 85_000, invoice('RE'));
  transfers(
    'B01',
    'B06',
    14,
    '2023-08-01',
    '2025-11-30',
    9_000,
    48_000,
    (i) => `Sous-traitance chantier ${i}`,
  );
  transfers(
    'B04',
    'B06',
    8,
    '2020-04-01',
    '2023-06-15',
    8_000,
    42_000,
    (i) => `Sous-traitance lot ${i}`,
  );
  transfers(
    'B05',
    'B06',
    5,
    '2018-01-10',
    '2020-01-31',
    7_500,
    36_000,
    (i) => `Sous-traitance lot ${i}`,
  );
  transfers(
    'B12',
    'B06',
    4,
    '2017-05-15',
    '2017-09-15',
    6_000,
    22_000,
    (i) => `Sous-traitance lot ${i}`,
  );
  transfers(
    'B11',
    'B06',
    3,
    '2018-06-01',
    '2019-04-30',
    5_000,
    18_000,
    (i) => `Sous-traitance lot ${i}`,
  );
  transfers(
    'B06',
    'B02',
    9,
    '2018-03-01',
    '2025-11-30',
    6_000,
    30_000,
    () => 'Honoraires de gestion',
  );
  transfers(
    'B02',
    'B03',
    7,
    '2018-06-01',
    '2025-10-31',
    4_000,
    15_000,
    () => 'Rémunération dirigeant',
  );
  transfers(
    'B02',
    'B10',
    5,
    '2019-01-15',
    '2025-09-30',
    20_000,
    75_000,
    (i) => `Prêt intragroupe ${i}`,
  );
  transfers('B01', 'B09', 3, '2024-01-15', '2025-06-30', 2_500, 9_000, () => 'Avance sur frais');
  transfers('B03', 'B09', 2, '2022-02-01', '2024-12-20', 1_500, 5_000, () => 'Remboursement');

  // Totaux reçus / envoyés par compte, comme un backend les calculerait.
  for (const n of nodes) {
    if (n.type !== 'COMPTE') continue;
    const sum = (dir: 'source' | 'target') =>
      edges
        .filter((e) => e.type === 'VIREMENT' && e[dir] === n.id)
        .reduce((total, e) => total + Number(e.properties['amount']), 0);
    n.properties['totalIn'] = sum('target');
    n.properties['totalOut'] = sum('source');
  }

  return { nodes, edges };
}
