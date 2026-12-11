import { revalidatePath } from "next/cache";
import { eq, and, inArray, or, ne, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  occasions,
  places,
  placeLocations,
  placeMatchDismissals,
  placeOccasions,
  placeTags,
  tags,
  users,
  userPlaces,
  placeComments,
  placeDishes,
  placeDishVotes,
  sharingGroups,
  sharingGroupMembers,
  groupInvitations,
  groupJoinRequests,
  savedFilters,
  auditLogs,
  invitations,
  sessions,
  placeLists,
  placeListItems,
  placeListVotes,
  groupPolls,
  groupPollOptions,
  groupPollVotes,
} from "@/db/schema";
import { normalizeDishName } from "@/lib/dishes";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { parseCityCountry } from "@/lib/location";
import { buildScopeKey, ensureDefaultOccasionsForScope } from "@/lib/workspace";

export type DemoAutoResetScope = "demo_only" | "full_instance";

export interface DemoAutoResetConfig {
  enabled: boolean;
  intervalMinutes: number;
  scope: DemoAutoResetScope;
  lastResetAt: string | null;
  nextResetAt: string | null;
  envLocked: boolean;
  hasPinLock: boolean;
  locked: boolean;
}

export interface DemoAdminDescriptor {
  username: string;
  name: string;
  email: string;
  role: "admin";
  locale: string;
}

interface DemoComment {
  author?: string;
  content: string;
}

interface DemoExtraLocation {
  label?: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
}

interface DemoDishSpec {
  name: string;
  author?: string;
  voters?: string[];
}

interface DemoPlace {
  name: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
  extraLocations?: DemoExtraLocation[];
  priceRange: string;
  notes: string;
  occasions: string[];
  tags: string[];
  createdByUser?: string;
  isClosed?: boolean;
  favorite?: boolean;
  personalStatus?: "pending" | "visited" | null;
  rating?: number | null;
  privateNotes?: string | null;
  comments?: DemoComment[];
  dishes?: DemoDishSpec[];
}

interface DemoPersonalPlace extends DemoPlace {
  ownerUsername: "admin" | "demo";
}

const DEFAULT_DEMO_ADMIN: DemoAdminDescriptor = {
  username: "admin",
  name: "Administrador Demo",
  email: "admin@gastromap.local",
  role: "admin",
  locale: "es",
};

const DEMO_GROUP_NAME = "Grupo Demo Gastro";
const LEGACY_DEMO_GROUP_NAMES = ["Tapeo & Amigos"];
const DEMO_SAVED_FILTERS = [
  {
    name: "Tapas económicas",
    criteria: {
      selectedPrices: ["€"],
      selectedOccasions: ["tapear"],
    },
  },
  {
    name: "Cenas especiales",
    criteria: {
      selectedPrices: ["€€€", "€€€€"],
      selectedOccasions: ["cita", "comer"],
    },
  },
];
const LEGACY_SAVED_FILTER_NAMES = ["Tapas en Granada", "Alta Cocina Internacional"];

interface DemoUserDescriptor {
  username: string;
  name: string;
  email: string;
  role: "user";
  locale: string;
  password?: string;
}

const DEMO_USERS: readonly DemoUserDescriptor[] = [
  {
    username: "demo",
    name: "Usuario Demo",
    email: "demo@gastromap.local",
    role: "user",
    locale: "es",
    password: "demo",
  },
  {
    username: "ana_demo",
    name: "Ana Demo",
    email: "ana@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "luis_demo",
    name: "Luis Demo",
    email: "luis@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "clara_demo",
    name: "Clara Demo",
    email: "clara@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "mateo_demo",
    name: "Mateo Demo",
    email: "mateo@demo.gastromap.local",
    role: "user",
    locale: "es",
  },
  {
    username: "sofia_demo",
    name: "Sofía Demo",
    email: "sofia@demo.gastromap.local",
    role: "user",
    locale: "en",
  },
];

const LEGACY_DEMO_USERNAMES = [
  "lauragourmet",
  "marcos_foodie",
  "elena_tapas",
  "carlos_chef",
  "sofia_viajera",
  "david_dulces",
  "marta_bcn",
  "javier_asador",
];

const LEGACY_DEMO_PLACE_NAMES = [
  "Los Diamantes",
  "Bodegas Castañeda",
  "Restaurante Chikito",
  "Taberna La Tana",
  "Bar La Campana",
  "Casa Lucio",
  "Chocolatería San Ginés",
  "Sala de Despiece",
  "DiverXO",
  "El Xampanyet",
  "Can Culleretes",
  "Pastisseria Escribà",
  "Bar Nestor",
  "La Cuchara de San Telmo",
  "El Rinconcillo",
  "Bodeguita Romero",
  "Casa Carmela",
  "Casa Pepe de la Judería",
  "A Taberna do Bispo",
  "Café Iruña",
  "Bodega El Pimpi",
  "El Campero",
  "Mesón de Cándido",
  "La Viña",
  "L'Antica Pizzeria Da Michele",
  "Osteria Francescana",
  "Trattoria Da Enzo al 29",
  "All'Antico Vinaio",
  "Le Relais de l'Entrecôte",
  "Du Pain et des Idées",
  "Bouillon Chartier",
  "Cervejaria Ramiro",
  "Pastéis de Belém",
  "Dishoom Covent Garden",
  "Ta Karamanlidika tou Fani",
  "Sukiyabashi Jiro",
  "Ichiran Ramen Shibuya",
  "Gyukatsu Motomura",
  "Jay Fai",
  "Thip Samai Pad Thai",
  "Café Clock Marrakech",
  "Parrilla Don Julio",
  "Pizzería Güerrín",
  "Katz's Delicatessen",
  "Joe's Pizza",
  "Peter Luger Steak House",
  "Taquería Los Cocuyos",
  "Pujol",
  "Central Restaurante",
  "La Mar Cebichería",
];

export const DEMO_PLACES: DemoPlace[] = [
  {
    name: "Taberna del Centro",
    city: "Madrid, España",
    address: "Calle Mayor, 18",
    latitude: 40.4158,
    longitude: -3.7061,
    googleMapsUrl: "https://maps.google.com/?q=40.4158,-3.7061",
    extraLocations: [
      {
        label: "Chamberí",
        city: "Madrid, España",
        address: "Calle de Ponzano, 44",
        latitude: 40.4402,
        longitude: -3.6989,
        googleMapsUrl: "https://maps.google.com/?q=40.4402,-3.6989",
      },
      {
        label: "Retiro",
        city: "Madrid, España",
        address: "Avenida de Menéndez Pelayo, 27",
        latitude: 40.4188,
        longitude: -3.6793,
        googleMapsUrl: "https://maps.google.com/?q=40.4188,-3.6793",
      },
    ],
    priceRange: "€",
    notes: "Tapas clásicas de barra, croquetas caseras y vermut de grifo a buen precio.",
    occasions: ["tapear", "grupos"],
    tags: ["tapas", "croquetas", "vermut", "terraza"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "visited",
    rating: 8.8,
    privateNotes: "Buena relación calidad-precio para ir al mediodía.",
    comments: [
      { author: "admin", content: "Ideal para empezar la ruta de tapeo por el centro." },
      { author: "ana_demo", content: "Las croquetas de jamón salen recién hechas y muy cremosas." },
    ],
    dishes: [
      { name: "Croquetas de jamón ibérico", author: "ana_demo", voters: ["admin", "luis_demo", "clara_demo", "demo"] },
      { name: "Ensaladilla rusa con ventresca", author: "admin", voters: ["ana_demo", "mateo_demo"] },
      { name: "Torreznos crujientes", author: "luis_demo", voters: ["admin"] },
    ],
  },
  {
    name: "Obrador Mañana",
    city: "Madrid, España",
    address: "Calle de Alcalá, 102",
    latitude: 40.4224,
    longitude: -3.6815,
    googleMapsUrl: "https://maps.google.com/?q=40.4224,-3.6815",
    extraLocations: [
      {
        label: "Malasaña",
        city: "Madrid, España",
        address: "Corredera Baja de San Pablo, 19",
        latitude: 40.4235,
        longitude: -3.7042,
        googleMapsUrl: "https://maps.google.com/?q=40.4235,-3.7042",
      },
      {
        label: "Eixample",
        city: "Barcelona, España",
        address: "Carrer d'Enric Granados, 58",
        latitude: 41.3905,
        longitude: 2.1578,
        googleMapsUrl: "https://maps.google.com/?q=41.3905,2.1578",
      },
    ],
    priceRange: "€",
    notes: "Pan de masa madre, tostadas variadas, bollería artesana y café de especialidad.",
    occasions: ["desayuno", "cafe"],
    tags: ["brunch", "cafe", "panaderia"],
    createdByUser: "clara_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.5,
    privateNotes: "Pedir el rollo de cardamomo si quedan recién horneados.",
    comments: [
      { author: "clara_demo", content: "Café muy equilibrado y ambiente tranquilo para desayunar." },
    ],
    dishes: [
      { name: "Rollo de cardamomo", author: "clara_demo", voters: ["admin", "sofia_demo", "demo"] },
      { name: "Tostada de aguacate y huevo poché", author: "sofia_demo", voters: ["clara_demo"] },
    ],
  },
  {
    name: "Brasa del Norte",
    city: "Madrid, España",
    address: "Paseo de la Castellana, 74",
    latitude: 40.4389,
    longitude: -3.6908,
    googleMapsUrl: "https://maps.google.com/?q=40.4389,-3.6908",
    priceRange: "€€€",
    notes: "Parrilla de carnes maduradas, pescados al carbón y carta amplia de vinos.",
    occasions: ["comer", "cita"],
    tags: ["parrilla", "carne", "vinos"],
    createdByUser: "luis_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 9.2,
    privateNotes: "Conviene reservar mesa junto a la ventana.",
    comments: [
      { author: "luis_demo", content: "Punto perfecto en la carne y guarnición de pimientos asados." },
      { author: "mateo_demo", content: "Servicio atento sin resultar agobiante." },
    ],
    dishes: [
      { name: "Chuletón de vaca madurada 45 días", author: "luis_demo", voters: ["admin", "mateo_demo", "ana_demo", "demo"] },
      { name: "Pimientos del piquillo confitados", author: "mateo_demo", voters: ["luis_demo", "admin"] },
      { name: "Tarta de queso al horno", author: "ana_demo", voters: ["luis_demo", "clara_demo"] },
    ],
  },
  {
    name: "Vermutería Argumosa",
    city: "Madrid, España",
    address: "Calle de Argumosa, 15",
    latitude: 40.4084,
    longitude: -3.6997,
    googleMapsUrl: "https://maps.google.com/?q=40.4084,-3.6997",
    priceRange: "€",
    notes: "Vermut de reserva, gildas picantes y tapas castizas de barra en Lavapiés.",
    occasions: ["tapear", "copas"],
    tags: ["vermut", "tapas", "terraza"],
    createdByUser: "ana_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Ideal para cerrar el domingo en el barrio.",
    comments: [
      { author: "ana_demo", content: "Muy buen ambiente en terraza y raciones generosas." },
    ],
    dishes: [
      { name: "Gildas picantes de anchoa", author: "ana_demo", voters: ["admin", "demo"] },
      { name: "Bravas con salsa brava casera", author: "admin", voters: ["ana_demo", "luis_demo"] },
    ],
  },
  {
    name: "Bodega Marítima",
    city: "Barcelona, España",
    address: "Carrer del Comerç, 25",
    latitude: 41.3868,
    longitude: 2.1815,
    googleMapsUrl: "https://maps.google.com/?q=41.3868,2.1815",
    priceRange: "€€",
    notes: "Platillos mediterráneos para compartir, conservas selectas y copas de vino.",
    occasions: ["tapear", "comer"],
    tags: ["marisco", "mediterranea", "vinos"],
    createdByUser: "ana_demo",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Pendiente para probar su arroz meloso.",
    comments: [
      { author: "ana_demo", content: "Mesas altas muy cómodas para picar algo informal." },
    ],
    dishes: [
      { name: "Bomba de la Barceloneta", author: "ana_demo", voters: ["admin", "mateo_demo", "sofia_demo"] },
      { name: "Navajas a la plancha", author: "mateo_demo", voters: ["ana_demo"] },
    ],
  },
  {
    name: "Café del Jardín",
    city: "Barcelona, España",
    address: "Rambla de Catalunya, 64",
    latitude: 41.3917,
    longitude: 2.1636,
    googleMapsUrl: "https://maps.google.com/?q=41.3917,2.1636",
    priceRange: "€",
    notes: "Patio interior luminoso para meriendas, tartas caseras e infusiones.",
    occasions: ["cafe", "desayuno"],
    tags: ["tartas", "cafe", "terraza"],
    createdByUser: "sofia_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.1,
    privateNotes: null,
    comments: [
      { author: "sofia_demo", content: "Great quiet courtyard for an afternoon coffee and cake." },
    ],
    dishes: [
      { name: "Carrot cake casera", author: "sofia_demo", voters: ["clara_demo", "ana_demo"] },
      { name: "Flat white de tueste ligero", author: "clara_demo", voters: ["sofia_demo"] },
    ],
  },
  {
    name: "Arrocería Costa",
    city: "Valencia, España",
    address: "Avenida del Puerto, 48",
    latitude: 39.4646,
    longitude: -0.3519,
    googleMapsUrl: "https://maps.google.com/?q=39.4646,-0.3519",
    priceRange: "€€",
    notes: "Arroces secos a la leña, calderetas y entrantes frescos de huerta.",
    occasions: ["comer", "grupos"],
    tags: ["arroces", "tradicional", "terraza"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "visited",
    rating: 9.0,
    privateNotes: "Encargar el arroz al hacer la reserva.",
    comments: [
      { author: "admin", content: "Arroz en su punto exacto, grano suelto y buen socarrat." },
    ],
    dishes: [
      { name: "Arroz del senyoret a la leña", author: "admin", voters: ["ana_demo", "luis_demo", "demo"] },
      { name: "Esgarraet valenciano", author: "luis_demo", voters: ["admin"] },
    ],
  },
  {
    name: "La Esquina Urbana",
    city: "Valencia, España",
    address: "Calle de Colón, 33",
    latitude: 39.4689,
    longitude: -0.3712,
    googleMapsUrl: "https://maps.google.com/?q=39.4689,-0.3712",
    extraLocations: [
      {
        label: "Ruzafa",
        city: "Valencia, España",
        address: "Calle de Sueca, 41",
        latitude: 39.4622,
        longitude: -0.3736,
        googleMapsUrl: "https://maps.google.com/?q=39.4622,-0.3736",
      },
      {
        label: "Nervión",
        city: "Sevilla, España",
        address: "Avenida Eduardo Dato, 49",
        latitude: 37.3834,
        longitude: -5.9739,
        googleMapsUrl: "https://maps.google.com/?q=37.3834,-5.9739",
      },
    ],
    priceRange: "€",
    notes: "Hamburguesas smash, bocadillos gourmet y patatas especiadas para cenar rápido.",
    occasions: ["informal", "grupos"],
    tags: ["burgers", "informal", "rapido"],
    createdByUser: "mateo_demo",
    favorite: false,
    personalStatus: null,
    rating: null,
    privateNotes: null,
    comments: [
      { author: "mateo_demo", content: "Pan brioche muy tierno y entrega rápida." },
    ],
  },
  {
    name: "Patio del Sur",
    city: "Sevilla, España",
    address: "Calle Betis, 22",
    latitude: 37.3819,
    longitude: -5.9999,
    googleMapsUrl: "https://maps.google.com/?q=37.3819,-5.9999",
    priceRange: "€€",
    notes: "Fritura andaluza, salmorejo cordobés y terraza con vistas al río.",
    occasions: ["tapear", "comer"],
    tags: ["tapas", "andaluza", "terraza"],
    createdByUser: "clara_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.7,
    privateNotes: "Muy agradable al atardecer.",
    comments: [
      { author: "clara_demo", content: "Cazón en adobo y tortilla de camarones muy recomendables." },
    ],
  },
  {
    name: "Barra de la Ría",
    city: "Bilbao, España",
    address: "Calle Licenciado Poza, 19",
    latitude: 43.2612,
    longitude: -2.9369,
    googleMapsUrl: "https://maps.google.com/?q=43.2612,-2.9369",
    priceRange: "€",
    notes: "Pintxos variados recién montados en barra, gildas y txakoli frío.",
    occasions: ["tapear", "informal"],
    tags: ["pintxos", "barra", "tradicional"],
    createdByUser: "luis_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Apuntado para próxima escapada al norte.",
    comments: [
      { author: "luis_demo", content: "Mucho movimiento de barra y pintxos calientes cada poco." },
    ],
  },
  {
    name: "Atelier Gastronómico",
    city: "Bilbao, España",
    address: "Alameda de Mazarredo, 14",
    latitude: 43.2665,
    longitude: -2.9317,
    googleMapsUrl: "https://maps.google.com/?q=43.2665,-2.9317",
    priceRange: "€€€€",
    notes: "Menú degustación de temporada basado en producto local y técnicas contemporáneas.",
    occasions: ["cita", "comer"],
    tags: ["degustacion", "autor", "especial"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Reservar con semanas de antelación para aniversario.",
    comments: [
      { author: "admin", content: "Propuesta cuidada de principio a fin con maridaje opcional." },
    ],
  },
  {
    name: "Chiringuito Horizonte",
    city: "Málaga, España",
    address: "Paseo Marítimo Pablo Ruiz Picasso, 31",
    latitude: 36.7186,
    longitude: -4.4041,
    googleMapsUrl: "https://maps.google.com/?q=36.7186,-4.4041",
    priceRange: "€€",
    notes: "Espetos a la brasa junto al mar, ensalada malagueña y arroces para grupos.",
    occasions: ["comer", "grupos"],
    tags: ["pescado", "playa", "terraza"],
    createdByUser: "ana_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.6,
    privateNotes: null,
    comments: [
      { author: "ana_demo", content: "Espetos de sardinas muy frescos a pie de playa." },
    ],
  },
  {
    name: "Coctelería Nocturna",
    city: "Málaga, España",
    address: "Calle Larios, 9",
    latitude: 36.7204,
    longitude: -4.4216,
    googleMapsUrl: "https://maps.google.com/?q=36.7204,-4.4216",
    priceRange: "€€",
    notes: "Cócteles clásicos y de autor con música ambiente suave y terraza elevada.",
    occasions: ["copas", "cita"],
    tags: ["cocteles", "nocturno", "terraza"],
    createdByUser: "mateo_demo",
    favorite: false,
    personalStatus: null,
    rating: null,
    privateNotes: null,
    comments: [
      { author: "mateo_demo", content: "Buenos sours y combinados sin ruido excesivo." },
    ],
  },
  {
    name: "Bistró Montmartre",
    city: "París, Francia",
    address: "Rue des Abbesses, 17",
    latitude: 48.8845,
    longitude: 2.3371,
    googleMapsUrl: "https://maps.google.com/?q=48.8845,2.3371",
    priceRange: "€€",
    notes: "Sopa de cebolla gratinada, pato confitado y tabla de quesos franceses.",
    occasions: ["comer", "cita"],
    tags: ["bistro", "francesa", "quesos"],
    createdByUser: "sofia_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.9,
    privateNotes: "Mesas pequeñas con mucho encanto.",
    comments: [
      { author: "sofia_demo", content: "Classic French bistro menu with attentive table service." },
    ],
  },
  {
    name: "Boulangerie Canal",
    city: "París, Francia",
    address: "Rue de Lancry, 34",
    latitude: 48.8712,
    longitude: 2.3629,
    googleMapsUrl: "https://maps.google.com/?q=48.8712,2.3629",
    priceRange: "€",
    notes: "Croissants de mantequilla, brioches rellenos y café para llevar junto al canal.",
    occasions: ["desayuno", "cafe"],
    tags: ["panaderia", "desayuno", "cafe"],
    createdByUser: "clara_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.4,
    privateNotes: null,
    comments: [
      { author: "clara_demo", content: "Hojaldre crujiente y recién salido del horno por la mañana." },
    ],
  },
  {
    name: "Trattoria del Ponte",
    city: "Roma, Italia",
    address: "Via dei Cappellari, 42",
    latitude: 41.8963,
    longitude: 12.4706,
    googleMapsUrl: "https://maps.google.com/?q=41.8963,12.4706",
    priceRange: "€€",
    notes: "Pasta fresca cacio e pepe, carbonara tradicional y tiramisú casero.",
    occasions: ["comer", "grupos"],
    tags: ["italiana", "pasta", "tradicional"],
    createdByUser: "admin",
    favorite: true,
    personalStatus: "visited",
    rating: 9.1,
    privateNotes: "Pedir el tiramisú al final.",
    comments: [
      { author: "admin", content: "Pasta al dente y raciones generosas en calle peatonal." },
    ],
  },
  {
    name: "Pizzería Vesuvio",
    city: "Roma, Italia",
    address: "Via Nazionale, 88",
    latitude: 41.9001,
    longitude: 12.4926,
    googleMapsUrl: "https://maps.google.com/?q=41.9001,12.4926",
    priceRange: "€",
    notes: "Pizza de masa fermentada en horno de leña con bordes aireados e ingredientes DOP.",
    occasions: ["informal", "comer"],
    tags: ["pizza", "horno", "informal"],
    createdByUser: "mateo_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
    comments: [
      { author: "mateo_demo", content: "Margherita clásica de libro y precio muy ajustado." },
    ],
  },
  {
    name: "Casa do Fado",
    city: "Lisboa, Portugal",
    address: "Rua da Bica de Duarte Belo, 15",
    latitude: 38.7094,
    longitude: -9.1466,
    googleMapsUrl: "https://maps.google.com/?q=38.7094,-9.1466",
    priceRange: "€€",
    notes: "Bacalao dorado, sardinas asadas y vinos verdes en local acogedor.",
    occasions: ["comer", "cita"],
    tags: ["portuguesa", "pescado", "vinos"],
    createdByUser: "luis_demo",
    favorite: false,
    personalStatus: "visited",
    rating: 8.3,
    privateNotes: null,
    comments: [
      { author: "luis_demo", content: "Bacalhau à brás muy sabroso y ambiente tranquilo." },
    ],
  },
  {
    name: "Pastelería del Mirador",
    city: "Lisboa, Portugal",
    address: "Praça do Comércio, 12",
    latitude: 38.7077,
    longitude: -9.1365,
    googleMapsUrl: "https://maps.google.com/?q=38.7077,-9.1365",
    priceRange: "€",
    notes: "Pasteles de nata templados con canela, tostadas y espresso portugués.",
    occasions: ["cafe", "desayuno"],
    tags: ["dulces", "cafe", "desayuno"],
    createdByUser: "ana_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.7,
    privateNotes: "Siempre pedir dos con canela.",
    comments: [
      { author: "ana_demo", content: "Crujientes por fuera y crema tibia espectacular." },
    ],
  },
  {
    name: "Market Kitchen Soho",
    city: "Londres, Reino Unido",
    address: "King's Cross Road, 21",
    latitude: 51.5293,
    longitude: -0.1172,
    googleMapsUrl: "https://maps.google.com/?q=51.5293,-0.1172",
    priceRange: "€€",
    notes: "Cocina especiada para compartir, panes naan al carbón y cócteles con té.",
    occasions: ["comer", "grupos"],
    tags: ["fusion", "curry", "cocteles"],
    createdByUser: "sofia_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
    comments: [
      { author: "sofia_demo", content: "Book ahead for dinner; the smoky grilled dishes stand out." },
    ],
  },
  {
    name: "Pub del Támesis",
    city: "Londres, Reino Unido",
    address: "Borough High Street, 44",
    latitude: 51.5048,
    longitude: -0.0906,
    googleMapsUrl: "https://maps.google.com/?q=51.5048,-0.0906",
    priceRange: "€€",
    notes: "Cervezas artesanales de barril, fish & chips y pastel de carne tradicional.",
    occasions: ["copas", "informal"],
    tags: ["cerveza", "pub", "informal"],
    createdByUser: "admin",
    favorite: false,
    personalStatus: null,
    rating: null,
    privateNotes: null,
    comments: [
      { author: "admin", content: "Buena selección de pintas locales tras pasear por el mercado." },
    ],
  },
  {
    name: "Ramen Shibuya",
    city: "Tokio, Japón",
    address: "Dogenzaka, 2-14",
    latitude: 35.6594,
    longitude: 139.6968,
    googleMapsUrl: "https://maps.google.com/?q=35.6594,139.6968",
    priceRange: "€",
    notes: "Caldo tonkotsu cocido durante 18 horas, fideos artesanales y gyozas.",
    occasions: ["informal", "comer"],
    tags: ["ramen", "japonesa", "caldo"],
    createdByUser: "mateo_demo",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Ir fuera de hora punta para no hacer fila.",
    comments: [
      { author: "mateo_demo", content: "Caldo intenso y huevo marinado en su punto." },
    ],
  },
  {
    name: "Barra Omakase Edo",
    city: "Tokio, Japón",
    address: "Ginza, 5-8",
    latitude: 35.6708,
    longitude: 139.7654,
    googleMapsUrl: "https://maps.google.com/?q=35.6708,139.7654",
    priceRange: "€€€€",
    notes: "Menú de nigiris de temporada preparados frente al comensal.",
    occasions: ["cita", "comer"],
    tags: ["sushi", "omakase", "especial"],
    createdByUser: "admin",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Experiencia única de barra japonesa.",
    comments: [
      { author: "admin", content: "Pescado de lonja y arroz templado con precisión milimétrica." },
    ],
  },
  {
    name: "Taquería Alameda",
    city: "Ciudad de México, México",
    address: "Calle Roma Norte, 56",
    latitude: 19.4195,
    longitude: -99.1624,
    googleMapsUrl: "https://maps.google.com/?q=19.4195,-99.1624",
    extraLocations: [
      {
        label: "Madrid Chueca",
        city: "Madrid, España",
        address: "Calle de Hortaleza, 63",
        latitude: 40.4239,
        longitude: -3.6991,
        googleMapsUrl: "https://maps.google.com/?q=40.4239,-3.6991",
      },
    ],
    priceRange: "€",
    notes: "Tacos al pastor al trompo, suadero y salsas tatemadas caseras.",
    occasions: ["informal", "tapear"],
    tags: ["tacos", "mexicana", "picante"],
    createdByUser: "clara_demo",
    favorite: true,
    personalStatus: "visited",
    rating: 9.3,
    privateNotes: "Pedir con piña asada y salsa verde.",
    comments: [
      { author: "clara_demo", content: "Tortilla recién hecha y carne jugosa." },
    ],
  },
  {
    name: "Parrilla Palermo",
    city: "Buenos Aires, Argentina",
    address: "Honduras, 4800",
    latitude: -34.5887,
    longitude: -58.4281,
    googleMapsUrl: "https://maps.google.com/?q=-34.5887,-58.4281",
    priceRange: "€€€",
    notes: "Cortes argentinos a la brasa, provoleta fundida y malbec de bodega.",
    occasions: ["comer", "grupos"],
    tags: ["parrilla", "carne", "vinos"],
    createdByUser: "luis_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
    comments: [
      { author: "luis_demo", content: "Bife de chorizo espectacular y empanadas de entrada." },
    ],
  },
  {
    name: "Bistró del Puerto (Centro)",
    city: "San Sebastián, España",
    address: "Calle Fermín Calbetón, 24",
    latitude: 43.3231,
    longitude: -1.9854,
    googleMapsUrl: "https://maps.google.com/?q=43.3231,-1.9854",
    priceRange: "€€",
    notes: "Cocina marinera de temporada, pintxos calientes y pescado del día a la parrilla.",
    occasions: ["comer", "tapear"],
    tags: ["pescado", "pintxos", "tradicional"],
    createdByUser: "ana_demo",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Ideal para probar la función Agrupar sedes en Salud de datos junto con Bistró del Puerto (Muelle).",
    comments: [
      { author: "ana_demo", content: "Merluza a la koskera increíble y trato muy cercano." },
    ],
  },
  {
    name: "Bistró del Puerto (Muelle)",
    city: "San Sebastián, España",
    address: "Paseo del Muelle, 12",
    latitude: 43.3221,
    longitude: -1.9882,
    googleMapsUrl: "https://maps.google.com/?q=43.3221,-1.9882",
    priceRange: "€€",
    notes: "Segunda sede frente al puerto deportivo con terraza soleada y arroz caldoso de marisco.",
    occasions: ["comer", "grupos"],
    tags: ["pescado", "terraza", "arroces"],
    createdByUser: "demo",
    favorite: true,
    personalStatus: "visited",
    rating: 8.9,
    privateNotes: null,
    comments: [
      { author: "demo", content: "Vistas estupendas al muelle y buena terraza." },
    ],
  },
  {
    name: "Mesón Antiguo de la Plaza",
    city: "Toledo, España",
    address: "Plaza de Zocodover, 11",
    latitude: 39.8594,
    longitude: -4.0211,
    googleMapsUrl: "https://maps.google.com/?q=39.8594,-4.0211",
    priceRange: "€€",
    notes: "Antigua casa de comidas tradicionales castellanas y carcamusas (ejemplo de local marcado como cerrado permanentemente).",
    occasions: ["comer", "tradicional"],
    tags: ["tradicional", "carne"],
    createdByUser: "mateo_demo",
    isClosed: true,
    favorite: false,
    personalStatus: null,
    rating: 7.4,
    privateNotes: "Ejemplo para demostrar el filtro Ocultar cerrados.",
    comments: [],
  },
];

const DEMO_PERSONAL_PLACES: DemoPersonalPlace[] = [
  {
    ownerUsername: "admin",
    name: "Sidrería Monte Verde",
    city: "San Sebastián, España",
    address: "Camino de Astigarraga, 8",
    latitude: 43.2856,
    longitude: -1.9482,
    googleMapsUrl: "https://maps.google.com/?q=43.2856,-1.9482",
    priceRange: "€€",
    notes: "Txuletón a la brasa, tortilla de bacalao y sidra al txotx en espacio privado personal.",
    occasions: ["comer", "grupos"],
    tags: ["sidreria", "carne", "tradicional"],
    favorite: true,
    personalStatus: "visited",
    rating: 9.4,
    privateNotes: "Guardado solo en Mapa Personal del administrador.",
  },
  {
    ownerUsername: "admin",
    name: "Taberna del Pilar",
    city: "Zaragoza, España",
    address: "Calle Alfonso I, 31",
    latitude: 41.6542,
    longitude: -0.8794,
    googleMapsUrl: "https://maps.google.com/?q=41.6542,-0.8794",
    priceRange: "€",
    notes: "Raciones del Tubo, migas aragonesas y croquetas de ternasco.",
    occasions: ["tapear", "informal"],
    tags: ["tapas", "economico"],
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Para la próxima parada camino al Pirineo.",
  },
  {
    ownerUsername: "admin",
    name: "Café Ribeira",
    city: "Oporto, Portugal",
    address: "Cais da Ribeira, 24",
    latitude: 41.1406,
    longitude: -8.613,
    googleMapsUrl: "https://maps.google.com/?q=41.1406,-8.613",
    priceRange: "€€",
    notes: "Francesinhas artesanales y café con vistas al puente Don Luis I.",
    occasions: ["cafe", "comer"],
    tags: ["cafe", "vistas"],
    favorite: true,
    personalStatus: "visited",
    rating: 8.8,
    privateNotes: "Mesa exterior al atardecer.",
  },
  {
    ownerUsername: "demo",
    name: "Canal Bakery & Brunch",
    city: "Ámsterdam, Países Bajos",
    address: "Prinsengracht, 412",
    latitude: 52.3694,
    longitude: 4.8834,
    googleMapsUrl: "https://maps.google.com/?q=52.3694,4.8834",
    priceRange: "€€",
    notes: "Huevos benedict, rolls de canela y café de tueste ligero junto al canal.",
    occasions: ["desayuno", "cafe"],
    tags: ["brunch", "cafe"],
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Apuntado en mi Mapa Personal de usuario.",
  },
  {
    ownerUsername: "demo",
    name: "Asador Acueducto",
    city: "Segovia, España",
    address: "Plaza del Azoguejo, 9",
    latitude: 40.9481,
    longitude: -4.1178,
    googleMapsUrl: "https://maps.google.com/?q=40.9481,-4.1178",
    priceRange: "€€€",
    notes: "Cochinillo asado en horno de leña y judiones de La Granja.",
    occasions: ["comer", "cita"],
    tags: ["tradicional", "carne"],
    favorite: false,
    personalStatus: "visited",
    rating: 9.0,
    privateNotes: "Reservar los domingos con antelación.",
  },
];

const DEMO_EXTRA_USER_INTERACTIONS: Array<{
  username: string;
  placeName: string;
  favorite: boolean;
  personalStatus: "pending" | "visited" | null;
  rating: number | null;
  privateNotes: string | null;
}> = [
  {
    username: "demo",
    placeName: "Taberna del Centro",
    favorite: true,
    personalStatus: "visited",
    rating: 9.1,
    privateNotes: "Sede de Retiro perfecta en fin de semana.",
  },
  {
    username: "demo",
    placeName: "Obrador Mañana",
    favorite: true,
    personalStatus: "visited",
    rating: 8.7,
    privateNotes: "Café muy bueno y fácil para teletrabajar.",
  },
  {
    username: "demo",
    placeName: "La Esquina Urbana",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Probar las smash burgers en Ruzafa.",
  },
  {
    username: "demo",
    placeName: "Patio del Sur",
    favorite: true,
    personalStatus: "visited",
    rating: 9.0,
    privateNotes: null,
  },
  {
    username: "demo",
    placeName: "Ramen Shibuya",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: "Para el viaje a Tokio.",
  },
  {
    username: "ana_demo",
    placeName: "Obrador Mañana",
    favorite: true,
    personalStatus: "visited",
    rating: 8.6,
    privateNotes: null,
  },
  {
    username: "ana_demo",
    placeName: "Patio del Sur",
    favorite: false,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
  },
  {
    username: "luis_demo",
    placeName: "Taberna del Centro",
    favorite: true,
    personalStatus: "pending",
    rating: null,
    privateNotes: null,
  },
  {
    username: "clara_demo",
    placeName: "Brasa del Norte",
    favorite: true,
    personalStatus: "visited",
    rating: 9.3,
    privateNotes: null,
  },
  {
    username: "mateo_demo",
    placeName: "Pizzería Vesuvio",
    favorite: true,
    personalStatus: "visited",
    rating: 9.0,
    privateNotes: null,
  },
  {
    username: "sofia_demo",
    placeName: "Market Kitchen Soho",
    favorite: true,
    personalStatus: "visited",
    rating: 8.9,
    privateNotes: null,
  },
];

const DEMO_PUBLIC_GUIDE_SLUG = "demo-ruta-madrid";
const DEMO_EXPLORE_INTERNATIONAL_SLUG = "demo-escapada-internacional";
const DEMO_EXPLORE_COAST_SLUG = "demo-ruta-costa";
const DEMO_EXPLORE_WORLD_SLUG = "demo-sabores-mundo";
const DEMO_EXPLORE_SPAIN_SLUG = "demo-tesoros-espana";
const DEMO_EXPLORE_EUROPE_BRUNCH_SLUG = "demo-cafes-europa";
const DEMO_EXPLORE_WINES_SLUG = "demo-bodegas-vinos";
const DEMO_EXPLORE_PERSONAL_NORTH_SLUG = "demo-personal-norte";
const DEMO_TRASH_PLACE_NAME = "Antiguo Café del Reloj";
const ALL_DEMO_GUIDE_SLUGS = [
  DEMO_PUBLIC_GUIDE_SLUG,
  DEMO_EXPLORE_INTERNATIONAL_SLUG,
  DEMO_EXPLORE_COAST_SLUG,
  DEMO_EXPLORE_WORLD_SLUG,
  DEMO_EXPLORE_SPAIN_SLUG,
  DEMO_EXPLORE_EUROPE_BRUNCH_SLUG,
  DEMO_EXPLORE_WINES_SLUG,
  DEMO_EXPLORE_PERSONAL_NORTH_SLUG,
] as const;
const DEMO_POLL_TITLE = "¿Dónde vamos a cenar este viernes?";

interface DemoPollSeedSpec {
  title: string;
  allowMultiple: boolean;
  status: "open" | "closed";
  createdByUsername: string;
  candidates: string[];
  votes: Array<{ username: string; candidate: string }>;
}

interface DemoExtraGroupSpec {
  name: string;
  icon: string;
  description: string;
  ownerUsername: string;
  requireJoinApproval?: boolean;
  members: Array<{ username: string; role: "admin" | "member" }>;
  places: DemoPlace[];
  invite?: {
    token: string;
    maxUses: number;
  };
  pendingJoinRequests?: string[];
  savedFilters?: Array<{ name: string; criteria: { prices: string[]; occasions: string[] } }>;
  poll?: DemoPollSeedSpec;
}

const DEMO_EXTRA_GROUPS: readonly DemoExtraGroupSpec[] = [
  {
    name: "Ruta Gastronómica España",
    icon: "🇪🇸",
    description: "Tapeo regional, asadores tradicionales y cocinas locales por toda España.",
    ownerUsername: "ana_demo",
    members: [
      { username: "ana_demo", role: "admin" },
      { username: "admin", role: "admin" },
      { username: "demo", role: "member" },
      { username: "luis_demo", role: "member" },
      { username: "sofia_demo", role: "member" },
    ],
    places: [
      {
        name: "Bodega Barrio Húmedo",
        city: "León, España",
        address: "Plaza de San Martín, 9",
        latitude: 42.5982,
        longitude: -5.5681,
        googleMapsUrl: "https://maps.google.com/?q=42.5982,-5.5681",
        extraLocations: [
          {
            label: "Astorga",
            city: "Astorga, España",
            address: "Plaza Mayor, 14",
            latitude: 42.4581,
            longitude: -6.0532,
            googleMapsUrl: "https://maps.google.com/?q=42.4581,-6.0532",
          },
        ],
        priceRange: "€",
        notes: "Tapas gratuitas con cada consumición, cecina curada y morcilla leonesa.",
        occasions: ["tapear", "grupos"],
        tags: ["tapas", "tradicional", "economico"],
        createdByUser: "ana_demo",
        favorite: true,
        personalStatus: "visited",
        rating: 9.1,
        privateNotes: "Empezar por la plaza de San Martín.",
        comments: [
          { author: "ana_demo", content: "Tapa generosa con cada ronda y buen ambiente de barra." },
        ],
      },
      {
        name: "Taberna Patio Blanco",
        city: "Córdoba, España",
        address: "Calle de las Flores, 12",
        latitude: 37.8801,
        longitude: -4.7798,
        googleMapsUrl: "https://maps.google.com/?q=37.8801,-4.7798",
        priceRange: "€€",
        notes: "Salmorejo cordobés cremoso, flamenquín casero y rabo de toro en patio florido.",
        occasions: ["comer", "tapear"],
        tags: ["andaluza", "patio", "tradicional"],
        createdByUser: "luis_demo",
        favorite: true,
        personalStatus: "visited",
        rating: 8.9,
        privateNotes: null,
        comments: [
          { author: "luis_demo", content: "El patio interior se agradece muchísimo al mediodía." },
        ],
      },
      {
        name: "Freiduría La Caleta",
        city: "Cádiz, España",
        address: "Calle de la Rosa, 28",
        latitude: 36.5316,
        longitude: -6.3012,
        googleMapsUrl: "https://maps.google.com/?q=36.5316,-6.3012",
        priceRange: "€",
        notes: "Cartuchos de bienmesabe, chocos fritos y ortiguillas recién hechas.",
        occasions: ["tapear", "informal"],
        tags: ["pescado", "freiduria", "playa"],
        createdByUser: "sofia_demo",
        favorite: false,
        personalStatus: "pending",
        rating: null,
        privateNotes: "Llevarlo para ver el atardecer junto al paseo.",
        comments: [
          { author: "sofia_demo", content: "Crujiente y nada aceitoso, ideal para compartir." },
        ],
      },
      {
        name: "Pulpería Ría Alta",
        city: "A Coruña, España",
        address: "Rúa da Franja, 34",
        latitude: 43.3705,
        longitude: -8.3991,
        googleMapsUrl: "https://maps.google.com/?q=43.3705,-8.3991",
        priceRange: "€€",
        notes: "Pulpo á feira en plato de madera, cachelos y empanada gallega del día.",
        occasions: ["comer", "grupos"],
        tags: ["gallega", "marisco", "tradicional"],
        createdByUser: "demo",
        favorite: true,
        personalStatus: "visited",
        rating: 9.0,
        privateNotes: null,
        comments: [
          { author: "demo", content: "Punto perfecto del pulpo y buen Albariño por copas." },
        ],
      },
      {
        name: "Asador Mudéjar",
        city: "Teruel, España",
        address: "Plaza del Torico, 7",
        latitude: 40.3428,
        longitude: -1.1069,
        googleMapsUrl: "https://maps.google.com/?q=40.3428,-1.1069",
        priceRange: "€€€",
        notes: "Paletilla de ternasco de Aragón, migas pastoriles y jamón DOP al corte.",
        occasions: ["comer", "cita"],
        tags: ["carne", "tradicional", "vinos"],
        createdByUser: "ana_demo",
        favorite: false,
        personalStatus: "pending",
        rating: null,
        privateNotes: "Reservar mesa para la comida del sábado.",
        comments: [],
      },
    ],
    invite: {
      token: "demo-invite-espana-2026",
      maxUses: 25,
    },
    savedFilters: [
      {
        name: "Tapeo económico",
        criteria: { prices: ["€"], occasions: ["tapear"] },
      },
    ],
    poll: {
      title: "¿Próxima escapada gastronómica de fin de semana?",
      allowMultiple: true,
      status: "open",
      createdByUsername: "ana_demo",
      candidates: ["Bodega Barrio Húmedo", "Taberna Patio Blanco", "Freiduría La Caleta"],
      votes: [
        { username: "ana_demo", candidate: "Taberna Patio Blanco" },
        { username: "luis_demo", candidate: "Bodega Barrio Húmedo" },
        { username: "sofia_demo", candidate: "Freiduría La Caleta" },
      ],
    },
  },
  {
    name: "Viajeros Foodie & Brunch",
    icon: "✈️",
    description: "Cafés de especialidad, desayunos artesanales y mesas urbanas por Europa y Asia.",
    ownerUsername: "clara_demo",
    requireJoinApproval: true,
    members: [
      { username: "clara_demo", role: "admin" },
      { username: "admin", role: "admin" },
      { username: "demo", role: "member" },
      { username: "mateo_demo", role: "member" },
      { username: "sofia_demo", role: "member" },
    ],
    places: [
      {
        name: "Café Mitte Roasters",
        city: "Berlín, Alemania",
        address: "Torstrasse, 112",
        latitude: 52.5284,
        longitude: 13.3982,
        googleMapsUrl: "https://maps.google.com/?q=52.5284,13.3982",
        priceRange: "€€",
        notes: "Tostador propio de café de filtro, shakshuka y tostadas de masa madre.",
        occasions: ["desayuno", "cafe"],
        tags: ["brunch", "cafe", "saludable"],
        createdByUser: "clara_demo",
        favorite: true,
        personalStatus: "visited",
        rating: 8.8,
        privateNotes: "Mesa tranquila al fondo para pasar la mañana.",
        comments: [
          { author: "clara_demo", content: "V60 impecable y boles de granola casera." },
        ],
      },
      {
        name: "Kaffeehaus Ringstrasse",
        city: "Viena, Austria",
        address: "Opernring, 15",
        latitude: 48.2027,
        longitude: 16.3665,
        googleMapsUrl: "https://maps.google.com/?q=48.2027,16.3665",
        priceRange: "€€",
        notes: "Café vienés clásico con apfelstrudel tibio y tarta de chocolate.",
        occasions: ["cafe", "desayuno"],
        tags: ["tartas", "cafe", "tradicional"],
        createdByUser: "sofia_demo",
        favorite: true,
        personalStatus: "visited",
        rating: 9.0,
        privateNotes: null,
        comments: [
          { author: "sofia_demo", content: "Classic wooden booths and warm strudel with vanilla cream." },
        ],
      },
      {
        name: "Bottega Brera",
        city: "Milán, Italia",
        address: "Via Solferino, 21",
        latitude: 45.4754,
        longitude: 9.1886,
        googleMapsUrl: "https://maps.google.com/?q=45.4754,9.1886",
        priceRange: "€€",
        notes: "Risotto alla milanese, tablas de quesos alpinos y spritz en terraza.",
        occasions: ["comer", "copas"],
        tags: ["italiana", "terraza", "aperitivo"],
        createdByUser: "mateo_demo",
        favorite: false,
        personalStatus: "pending",
        rating: null,
        privateNotes: "Probar en horario de aperitivo.",
        comments: [],
      },
      {
        name: "Casa Matcha Gion",
        city: "Kioto, Japón",
        address: "Shinbashi-dori, 64",
        latitude: 35.0048,
        longitude: 135.7745,
        googleMapsUrl: "https://maps.google.com/?q=35.0048,135.7745",
        priceRange: "€€",
        notes: "Ceremonia de té matcha de Uji, parfait artesanal y wagashi de temporada.",
        occasions: ["cafe", "cita"],
        tags: ["japonesa", "matcha", "postres"],
        createdByUser: "clara_demo",
        favorite: true,
        personalStatus: "pending",
        rating: null,
        privateNotes: null,
        comments: [
          { author: "clara_demo", content: "Rincón precioso junto al canal de Gion." },
        ],
      },
    ],
    invite: {
      token: "demo-invite-viajeros-2026",
      maxUses: 15,
    },
    poll: {
      title: "¿Qué ciudad inauguramos en el próximo viaje brunch?",
      allowMultiple: false,
      status: "open",
      createdByUsername: "clara_demo",
      candidates: ["Café Mitte Roasters", "Kaffeehaus Ringstrasse", "Bottega Brera"],
      votes: [
        { username: "clara_demo", candidate: "Café Mitte Roasters" },
        { username: "sofia_demo", candidate: "Bottega Brera" },
      ],
    },
  },
  {
    name: "Mesa Especial & Vinos",
    icon: "🍷",
    description: "Vinotecas históricas, bodegas con encanto y alta cocina para celebraciones.",
    ownerUsername: "luis_demo",
    members: [
      { username: "luis_demo", role: "admin" },
      { username: "admin", role: "admin" },
      { username: "ana_demo", role: "member" },
      { username: "clara_demo", role: "member" },
      { username: "mateo_demo", role: "member" },
    ],
    places: [
      {
        name: "Calado de Haro",
        city: "Haro, España",
        address: "Barrio de la Estación, 11",
        latitude: 42.5818,
        longitude: -2.8511,
        googleMapsUrl: "https://maps.google.com/?q=42.5818,-2.8511",
        priceRange: "€€€",
        notes: "Bodega subterránea con cata vertical de reservas y chuletillas al sarmiento.",
        occasions: ["cita", "grupos"],
        tags: ["vinos", "bodega", "carne"],
        createdByUser: "luis_demo",
        favorite: true,
        personalStatus: "visited",
        rating: 9.5,
        privateNotes: "Visitar primero los calados centenarios.",
        comments: [
          { author: "luis_demo", content: "Gran maridaje y explicación de añadas." },
        ],
      },
      {
        name: "Bistrot des Chartrons",
        city: "Burdeos, Francia",
        address: "Rue Notre-Dame, 46",
        latitude: 44.8516,
        longitude: -0.5718,
        googleMapsUrl: "https://maps.google.com/?q=44.8516,-0.5718",
        priceRange: "€€€",
        notes: "Magret de pato a la brasa y selección de tintos de la orilla izquierda.",
        occasions: ["comer", "cita"],
        tags: ["francesa", "vinos", "especial"],
        createdByUser: "ana_demo",
        favorite: false,
        personalStatus: "visited",
        rating: 8.7,
        privateNotes: null,
        comments: [],
      },
      {
        name: "Bouchon Terreaux",
        city: "Lyon, Francia",
        address: "Rue Mercière, 29",
        latitude: 45.7621,
        longitude: 4.8329,
        googleMapsUrl: "https://maps.google.com/?q=45.7621,4.8329",
        priceRange: "€€€",
        notes: "Quenelle de lucio tradicional, salchichón brioché y carta de Côtes du Rhône.",
        occasions: ["comer", "tradicional"],
        tags: ["francesa", "tradicional", "vinos"],
        createdByUser: "mateo_demo",
        favorite: false,
        personalStatus: "pending",
        rating: null,
        privateNotes: null,
        comments: [],
      },
      {
        name: "Lagar del Duero",
        city: "Valladolid, España",
        address: "Calle Correos, 18",
        latitude: 41.6531,
        longitude: -4.7289,
        googleMapsUrl: "https://maps.google.com/?q=41.6531,-4.7289",
        priceRange: "€€€€",
        notes: "Lechazo asado en horno de leña y menú degustación con tintos Ribera del Duero.",
        occasions: ["cita", "comer"],
        tags: ["degustacion", "vinos", "especial"],
        createdByUser: "clara_demo",
        favorite: true,
        personalStatus: "visited",
        rating: 9.2,
        privateNotes: "Encargar cuarto de lechazo al reservar.",
        comments: [
          { author: "clara_demo", content: "Servicio de sala impecable para una cena de celebración." },
        ],
      },
    ],
    pendingJoinRequests: ["demo"],
    poll: {
      title: "¿Bodega ganadora para la cena anual del grupo?",
      allowMultiple: false,
      status: "closed",
      createdByUsername: "luis_demo",
      candidates: ["Calado de Haro", "Lagar del Duero", "Bistrot des Chartrons"],
      votes: [
        { username: "luis_demo", candidate: "Calado de Haro" },
        { username: "ana_demo", candidate: "Calado de Haro" },
        { username: "clara_demo", candidate: "Lagar del Duero" },
      ],
    },
  },
];

const SETTING_ENABLED = "demo_auto_reset_enabled";
const SETTING_INTERVAL = "demo_auto_reset_interval_minutes";
const SETTING_SCOPE = "demo_auto_reset_scope";
const SETTING_LAST_AT = "demo_auto_reset_last_at";
const SETTING_NEXT_AT = "demo_auto_reset_next_at";
const SETTING_LOCK_PIN_HASH = "demo_auto_reset_lock_hash";

const DEMO_AUTO_SETTING_KEYS = [
  SETTING_ENABLED,
  SETTING_INTERVAL,
  SETTING_SCOPE,
  SETTING_LAST_AT,
  SETTING_NEXT_AT,
  SETTING_LOCK_PIN_HASH,
] as const;

export function getEnvDemoAutoResetOverride(): {
  envEnabled: boolean;
  envLocked: boolean;
  envIntervalMinutes: number | null;
  envScope: DemoAutoResetScope | null;
} {
  const rawEnabled = process.env.DEMO_AUTO_RESET_ENABLED?.trim().toLowerCase();
  const rawLocked = process.env.DEMO_AUTO_RESET_LOCKED?.trim().toLowerCase();
  const envEnabled = rawEnabled === "true" || rawEnabled === "1";
  const envLocked = envEnabled || rawLocked === "true" || rawLocked === "1";

  const rawInterval = process.env.DEMO_AUTO_RESET_INTERVAL_MINUTES?.trim();
  const parsedInterval = rawInterval ? Number(rawInterval) : NaN;
  const envIntervalMinutes =
    Number.isFinite(parsedInterval) && parsedInterval > 0
      ? clampDemoResetInterval(parsedInterval)
      : null;

  const rawScope = process.env.DEMO_AUTO_RESET_SCOPE?.trim().toLowerCase();
  const envScope: DemoAutoResetScope | null =
    rawScope === "full_instance" || rawScope === "demo_only" ? rawScope : null;

  return { envEnabled, envLocked, envIntervalMinutes, envScope };
}

interface SchedulerState {
  inFlightPromise: Promise<void> | null;
  lastCheckAtMs: number;
  intervalHandle: ReturnType<typeof setInterval> | null;
}

const globalForDemoReset = globalThis as unknown as {
  __gastromapDemoAutoReset?: SchedulerState;
};

function getSchedulerState(): SchedulerState {
  if (!globalForDemoReset.__gastromapDemoAutoReset) {
    globalForDemoReset.__gastromapDemoAutoReset = {
      inFlightPromise: null,
      lastCheckAtMs: 0,
      intervalHandle: null,
    };
  }
  return globalForDemoReset.__gastromapDemoAutoReset;
}

export function clampDemoResetInterval(minutes: number): number {
  if (!Number.isFinite(minutes)) return 60;
  return Math.min(10080, Math.max(5, Math.round(minutes)));
}

async function upsertAppSetting(key: string, value: string | null) {
  await db
    .insert(appSettings)
    .values({
      key,
      value,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value,
        updatedAt: new Date(),
      },
    });
}

/**
 * Lee la configuración actual de la demo auto-reiniciable desde `app_settings`.
 */
export async function getDemoAutoResetConfig(): Promise<DemoAutoResetConfig> {
  const env = getEnvDemoAutoResetOverride();
  try {
    const rows = await db
      .select({ key: appSettings.key, value: appSettings.value })
      .from(appSettings)
      .where(inArray(appSettings.key, [...DEMO_AUTO_SETTING_KEYS]));

    const map = new Map(rows.map((r) => [r.key, r.value]));
    const enabled = env.envEnabled ? true : map.get(SETTING_ENABLED) === "true";
    const parsedInterval = Number(map.get(SETTING_INTERVAL) || "60");
    const intervalMinutes = env.envIntervalMinutes ?? clampDemoResetInterval(parsedInterval);
    const rawScope = map.get(SETTING_SCOPE);
    const scope: DemoAutoResetScope =
      env.envScope ?? (rawScope === "full_instance" ? "full_instance" : "demo_only");
    const lastResetAt = map.get(SETTING_LAST_AT) || null;
    const nextResetAt = map.get(SETTING_NEXT_AT) || null;
    const hasPinLock = Boolean(map.get(SETTING_LOCK_PIN_HASH));

    return {
      enabled,
      intervalMinutes,
      scope,
      lastResetAt,
      nextResetAt,
      envLocked: env.envLocked,
      hasPinLock,
      locked: env.envLocked || hasPinLock,
    };
  } catch {
    return {
      enabled: env.envEnabled,
      intervalMinutes: env.envIntervalMinutes ?? 60,
      scope: env.envScope ?? "demo_only",
      lastResetAt: null,
      nextResetAt: null,
      envLocked: env.envLocked,
      hasPinLock: false,
      locked: env.envLocked,
    };
  }
}

export async function verifyDemoAutoResetLock(pin?: string | null): Promise<{
  ok: boolean;
  error?: string;
}> {
  const env = getEnvDemoAutoResetOverride();
  if (env.envLocked) {
    return {
      ok: false,
      error:
        "La configuración de demo automática está bloqueada mediante variables de entorno del servidor (.env / Docker) y no se puede desactivar desde la web.",
    };
  }

  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, SETTING_LOCK_PIN_HASH))
    .limit(1);

  if (!row?.value) {
    return { ok: true };
  }

  const candidate = pin?.trim() ?? "";
  if (!candidate) {
    return {
      ok: false,
      error: "Introduce el PIN o clave maestra de bloqueo para modificar o desactivar la demo.",
    };
  }

  const valid = await verifyPassword(row.value, candidate);
  if (!valid) {
    return { ok: false, error: "El PIN o clave maestra de bloqueo es incorrecto." };
  }

  return { ok: true };
}

export async function setDemoAutoResetLockPin(pin: string | null): Promise<void> {
  const clean = pin?.trim() ?? "";
  if (!clean) {
    await db.delete(appSettings).where(eq(appSettings.key, SETTING_LOCK_PIN_HASH));
    return;
  }
  const hashed = await hashPassword(clean);
  await upsertAppSetting(SETTING_LOCK_PIN_HASH, hashed);
}

export async function saveDemoAutoResetSettings(config: {
  enabled: boolean;
  intervalMinutes: number;
  scope: DemoAutoResetScope;
  lastResetAt?: string | null;
  nextResetAt?: string | null;
}): Promise<void> {
  const intervalMinutes = clampDemoResetInterval(config.intervalMinutes);
  await Promise.all([
    upsertAppSetting(SETTING_ENABLED, config.enabled ? "true" : "false"),
    upsertAppSetting(SETTING_INTERVAL, String(intervalMinutes)),
    upsertAppSetting(SETTING_SCOPE, config.scope),
    ...(config.lastResetAt !== undefined
      ? [upsertAppSetting(SETTING_LAST_AT, config.lastResetAt)]
      : []),
    ...(config.nextResetAt !== undefined
      ? [upsertAppSetting(SETTING_NEXT_AT, config.nextResetAt)]
      : []),
  ]);
}

async function upsertUserInteraction(
  userId: string,
  placeId: string,
  item: DemoPlace
) {
  const [existing] = await db
    .select({ id: userPlaces.id })
    .from(userPlaces)
    .where(and(eq(userPlaces.placeId, placeId), eq(userPlaces.userId, userId)))
    .limit(1);

  if (!existing) {
    await db.insert(userPlaces).values({
      userId,
      placeId,
      favorite: item.favorite ?? false,
      personalStatus: item.personalStatus ?? null,
      rating: item.rating ?? null,
      privateNotes: item.privateNotes ?? null,
    });
  } else {
    await db
      .update(userPlaces)
      .set({
        favorite: item.favorite ?? false,
        personalStatus: item.personalStatus ?? null,
        rating: item.rating ?? null,
        privateNotes: item.privateNotes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(userPlaces.id, existing.id));
  }
}

/**
 * Crea o actualiza de forma idempotente el entorno demo genérico (cuenta `admin` / `admin`,
 * 5 usuarios `*_demo`, `Grupo Demo Gastro`, 24 establecimientos, comentarios y filtros guardados).
 */
export async function ensureDemoAccountsExist(): Promise<void> {
  const [adminPasswordHash, demoDefaultPasswordHash, simpleDemoPasswordHash] =
    await Promise.all([
      hashPassword("admin"),
      hashPassword("demo1234"),
      hashPassword("demo"),
    ]);

  const [existingAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      or(
        eq(users.username, DEFAULT_DEMO_ADMIN.username),
        eq(users.email, DEFAULT_DEMO_ADMIN.email)
      )
    )
    .limit(1);

  if (!existingAdmin) {
    await db.insert(users).values({
      username: DEFAULT_DEMO_ADMIN.username,
      name: DEFAULT_DEMO_ADMIN.name,
      email: DEFAULT_DEMO_ADMIN.email,
      passwordHash: adminPasswordHash,
      role: DEFAULT_DEMO_ADMIN.role,
      locale: DEFAULT_DEMO_ADMIN.locale,
    });
  }

  const normalDemo = DEMO_USERS[0];
  const [existingNormal] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      or(eq(users.username, normalDemo.username), eq(users.email, normalDemo.email))
    )
    .limit(1);

  if (!existingNormal) {
    await db.insert(users).values({
      username: normalDemo.username,
      name: normalDemo.name,
      email: normalDemo.email,
      passwordHash:
        normalDemo.password === "demo"
          ? simpleDemoPasswordHash
          : demoDefaultPasswordHash,
      role: normalDemo.role,
      locale: normalDemo.locale,
    });
  }
}

async function seedDemoPlaceWithDetails(params: {
  groupId: string | null;
  scopeKey: string;
  item: DemoPlace;
  defaultOwnerId: string;
  actorId?: string | null;
  userMap: Record<string, string>;
  deletedAt?: Date | null;
}): Promise<{ placeId: string; inserted: boolean }> {
  const { groupId, scopeKey, item, defaultOwnerId, actorId, userMap, deletedAt = null } = params;
  const creatorId =
    (item.createdByUser && userMap[item.createdByUser]) || defaultOwnerId;

  const [existing] = await db
    .select({ id: places.id })
    .from(places)
    .where(
      groupId === null
        ? and(
            isNull(places.groupId),
            eq(places.createdById, defaultOwnerId),
            eq(places.name, item.name),
            eq(places.city, item.city)
          )
        : and(
            eq(places.groupId, groupId),
            eq(places.name, item.name),
            eq(places.city, item.city)
          )
    )
    .limit(1);

  let placeId: string;
  let inserted = false;
  if (existing) {
    placeId = existing.id;
    await db
      .update(places)
      .set({
        country: parseCityCountry(item.city, item.address).country,
        address: item.address,
        latitude: item.latitude,
        longitude: item.longitude,
        googleMapsUrl: item.googleMapsUrl,
        priceRange: item.priceRange,
        notes: item.notes,
        isClosed: Boolean(item.isClosed),
        deletedAt,
        updatedAt: new Date(),
      })
      .where(eq(places.id, placeId));
  } else {
    const [newPlace] = await db
      .insert(places)
      .values({
        groupId,
        name: item.name,
        city: item.city,
        country: parseCityCountry(item.city, item.address).country,
        address: item.address,
        latitude: item.latitude,
        longitude: item.longitude,
        googleMapsUrl: item.googleMapsUrl,
        priceRange: item.priceRange,
        notes: item.notes,
        isClosed: Boolean(item.isClosed),
        deletedAt,
        communityPublished: true,
        createdById: creatorId,
      })
      .returning({ id: places.id });
    placeId = newPlace.id;
    inserted = true;
  }

  await db.delete(placeLocations).where(eq(placeLocations.placeId, placeId));
  if (item.extraLocations && item.extraLocations.length > 0) {
    await db.insert(placeLocations).values(
      item.extraLocations.map((loc) => ({
        placeId,
        label: loc.label ?? null,
        address: loc.address,
        city: loc.city,
        country: parseCityCountry(loc.city, loc.address).country,
        latitude: loc.latitude,
        longitude: loc.longitude,
        googleMapsUrl: loc.googleMapsUrl,
        mapsUrlKey: loc.googleMapsUrl,
      }))
    );
  }

  for (const occ of item.occasions) {
    const [existingOcc] = await db
      .select({ id: placeOccasions.id })
      .from(placeOccasions)
      .where(and(eq(placeOccasions.placeId, placeId), eq(placeOccasions.occasion, occ)))
      .limit(1);
    if (!existingOcc) {
      await db.insert(placeOccasions).values({ placeId, occasion: occ });
    }
  }

  for (const t of item.tags) {
    await db
      .insert(tags)
      .values({ scopeKey, id: t, name: t })
      .onConflictDoNothing();
    const [existingTag] = await db
      .select({ id: placeTags.id })
      .from(placeTags)
      .where(and(eq(placeTags.placeId, placeId), eq(placeTags.tag, t)))
      .limit(1);
    if (!existingTag) {
      await db.insert(placeTags).values({ placeId, tag: t });
    }
  }

  await upsertUserInteraction(defaultOwnerId, placeId, item);
  if (groupId !== null && actorId && actorId !== defaultOwnerId) {
    await upsertUserInteraction(actorId, placeId, item);
  }

  if (
    groupId !== null &&
    item.createdByUser &&
    userMap[item.createdByUser] &&
    userMap[item.createdByUser] !== defaultOwnerId
  ) {
    const otherUserId = userMap[item.createdByUser];
    const [otherInter] = await db
      .select({ id: userPlaces.id })
      .from(userPlaces)
      .where(and(eq(userPlaces.placeId, placeId), eq(userPlaces.userId, otherUserId)))
      .limit(1);
    if (!otherInter) {
      await db.insert(userPlaces).values({
        userId: otherUserId,
        placeId,
        favorite: true,
        personalStatus: "visited",
        rating: 8.8,
      });
    }
  }

  if (item.comments && item.comments.length > 0) {
    for (const comment of item.comments) {
      const commentAuthorId =
        (comment.author && userMap[comment.author]) || defaultOwnerId;
      const [existingComment] = await db
        .select({ id: placeComments.id })
        .from(placeComments)
        .where(
          and(
            eq(placeComments.placeId, placeId),
            eq(placeComments.userId, commentAuthorId),
            eq(placeComments.content, comment.content)
          )
        )
        .limit(1);
      if (!existingComment) {
        await db.insert(placeComments).values({
          placeId,
          userId: commentAuthorId,
          content: comment.content,
        });
      }
    }
  }

  if (item.dishes && item.dishes.length > 0) {
    for (const dish of item.dishes) {
      const dishAuthorId = (dish.author && userMap[dish.author]) || defaultOwnerId;
      const normalized = normalizeDishName(dish.name);
      if (!normalized) continue;

      let [existingDish] = await db
        .select({ id: placeDishes.id })
        .from(placeDishes)
        .where(
          and(
            eq(placeDishes.placeId, placeId),
            eq(placeDishes.normalizedName, normalized)
          )
        )
        .limit(1);

      if (!existingDish) {
        const [createdDish] = await db
          .insert(placeDishes)
          .values({
            placeId,
            name: dish.name,
            normalizedName: normalized,
            createdById: dishAuthorId,
          })
          .returning({ id: placeDishes.id });
        existingDish = createdDish;
      }

      if (existingDish) {
        const voterUserIds = new Set<string>([dishAuthorId]);
        for (const voterUsername of dish.voters || []) {
          const voterId = userMap[voterUsername];
          if (voterId) voterUserIds.add(voterId);
        }
        for (const voterId of voterUserIds) {
          await db
            .insert(placeDishVotes)
            .values({ dishId: existingDish.id, userId: voterId })
            .onConflictDoNothing();
        }
      }
    }
  }

  return { placeId, inserted };
}

async function seedDemoPollForGroup(params: {
  groupId: string;
  poll: DemoPollSeedSpec;
  placeIdByName: Record<string, string>;
  userMap: Record<string, string>;
  fallbackUserId: string;
}) {
  const { groupId, poll, placeIdByName, userMap, fallbackUserId } = params;
  const [existingPoll] = await db
    .select({ id: groupPolls.id })
    .from(groupPolls)
    .where(and(eq(groupPolls.groupId, groupId), eq(groupPolls.title, poll.title)))
    .limit(1);
  if (existingPoll) return;

  const creatorId = userMap[poll.createdByUsername] ?? fallbackUserId;
  const [createdPoll] = await db
    .insert(groupPolls)
    .values({
      groupId,
      createdById: creatorId,
      title: poll.title,
      allowMultiple: poll.allowMultiple,
      status: poll.status,
    })
    .returning({ id: groupPolls.id });

  const optionIdByName: Record<string, string> = {};
  for (let i = 0; i < poll.candidates.length; i += 1) {
    const pName = poll.candidates[i];
    const pid = placeIdByName[pName];
    if (!pid) continue;
    const [opt] = await db
      .insert(groupPollOptions)
      .values({
        pollId: createdPoll.id,
        placeId: pid,
        position: i,
      })
      .returning({ id: groupPollOptions.id });
    optionIdByName[pName] = opt.id;
  }

  for (const v of poll.votes) {
    const uid = userMap[v.username];
    const oid = optionIdByName[v.candidate];
    if (!uid || !oid) continue;
    await db
      .insert(groupPollVotes)
      .values({ pollId: createdPoll.id, optionId: oid, userId: uid })
      .onConflictDoNothing();
  }
}

export async function seedDemoCore(options?: {
  actor?: { id: string; username: string | null } | null;
  adminUser?: DemoAdminDescriptor;
  adminPasswordHash?: string;
  forceResetAdminPassword?: boolean;
}): Promise<{ count: number; insertedCount: number }> {
  const adminUser = options?.adminUser ?? DEFAULT_DEMO_ADMIN;
  const adminPasswordHash = options?.adminPasswordHash ?? (await hashPassword("admin"));
  const demoPasswordHash = await hashPassword("demo1234");
  const simpleDemoPasswordHash = await hashPassword("demo");
  const actor = options?.actor ?? null;

  const [existingDemoAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      or(
        eq(users.username, adminUser.username),
        eq(users.email, adminUser.email)
      )
    )
    .limit(1);

  let demoAdminId: string;
  if (existingDemoAdmin) {
    demoAdminId = existingDemoAdmin.id;
    if (options?.forceResetAdminPassword || existingDemoAdmin.id !== actor?.id) {
      await db
        .update(users)
        .set({
          username: adminUser.username,
          name: adminUser.name,
          role: "admin",
          status: "active",
          passwordHash: adminPasswordHash,
          locale: adminUser.locale,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingDemoAdmin.id));
    }
  } else {
    const [createdAdmin] = await db
      .insert(users)
      .values({
        username: adminUser.username,
        name: adminUser.name,
        email: adminUser.email,
        passwordHash: adminPasswordHash,
        role: adminUser.role,
        locale: adminUser.locale,
      })
      .returning({ id: users.id });
    demoAdminId = createdAdmin.id;
  }

  const userMap: Record<string, string> = {
    [adminUser.username]: demoAdminId,
  };
  if (actor?.username) {
    userMap[actor.username] = actor.id;
  }

  for (const demoUser of DEMO_USERS) {
    const effectiveDemoPasswordHash =
      demoUser.password === "demo" ? simpleDemoPasswordHash : demoPasswordHash;
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.username, demoUser.username), eq(users.email, demoUser.email)))
      .limit(1);

    if (existing) {
      userMap[demoUser.username] = existing.id;
      await db
        .update(users)
        .set({
          username: demoUser.username,
          name: demoUser.name,
          passwordHash: effectiveDemoPasswordHash,
          locale: demoUser.locale,
          status: "active",
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id));
    } else {
      const [newUser] = await db
        .insert(users)
        .values({
          username: demoUser.username,
          name: demoUser.name,
          email: demoUser.email,
          passwordHash: effectiveDemoPasswordHash,
          role: demoUser.role,
          locale: demoUser.locale,
        })
        .returning({ id: users.id });
      userMap[demoUser.username] = newUser.id;
    }
  }

  await db.delete(placeComments).where(eq(placeComments.content, ""));

  const [existingGroup] = await db
    .select({ id: sharingGroups.id })
    .from(sharingGroups)
    .where(
      and(
        eq(sharingGroups.ownerUserId, demoAdminId),
        eq(sharingGroups.name, DEMO_GROUP_NAME)
      )
    )
    .limit(1);

  let demoGroupId: string;
  if (!existingGroup) {
    const [createdGroup] = await db
      .insert(sharingGroups)
      .values({
        name: DEMO_GROUP_NAME,
        icon: "🍽️",
        description: "Grupo de demostración con locales genéricos y usuarios de prueba",
        ownerUserId: demoAdminId,
      })
      .returning({ id: sharingGroups.id });
    demoGroupId = createdGroup.id;
  } else {
    demoGroupId = existingGroup.id;
  }

  const demoScopeKey = buildScopeKey(demoGroupId, demoAdminId);
  await ensureDefaultOccasionsForScope(demoScopeKey);

  await db
    .insert(sharingGroupMembers)
    .values({ groupId: demoGroupId, userId: demoAdminId, role: "admin" })
    .onConflictDoNothing();

  if (actor && actor.id !== demoAdminId) {
    await db
      .insert(sharingGroupMembers)
      .values({ groupId: demoGroupId, userId: actor.id, role: "admin" })
      .onConflictDoNothing();
  }

  for (const demoUser of DEMO_USERS) {
    const uid = userMap[demoUser.username];
    if (uid) {
      await db
        .insert(sharingGroupMembers)
        .values({ groupId: demoGroupId, userId: uid, role: "member" })
        .onConflictDoNothing();
    }
  }

  let insertedCount = 0;
  const groupIdByName: Record<string, string> = {
    [DEMO_GROUP_NAME]: demoGroupId,
  };
  const placeIdByGroupAndName: Record<string, Record<string, string>> = {
    [DEMO_GROUP_NAME]: {},
  };
  const placeIdByName = placeIdByGroupAndName[DEMO_GROUP_NAME];

  for (const item of DEMO_PLACES) {
    const { placeId, inserted } = await seedDemoPlaceWithDetails({
      groupId: demoGroupId,
      scopeKey: demoScopeKey,
      item,
      defaultOwnerId: demoAdminId,
      actorId: actor?.id ?? null,
      userMap,
    });
    if (inserted) insertedCount++;
    placeIdByName[item.name] = placeId;
  }

  // Sembrar 1 local en papelera de 30 días para demostrar recuperación en /admin y /group-admin
  const trashDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  await seedDemoPlaceWithDetails({
    groupId: demoGroupId,
    scopeKey: demoScopeKey,
    item: {
      name: DEMO_TRASH_PLACE_NAME,
      city: "Madrid, España",
      address: "Calle de Atocha, 68",
      latitude: 40.4119,
      longitude: -3.6974,
      googleMapsUrl: "https://maps.google.com/?q=40.4119,-3.6974",
      priceRange: "€",
      notes: "Local enviado a la papelera para probar restauración antes de 30 días.",
      occasions: ["cafe"],
      tags: ["cafe"],
      createdByUser: "admin",
      favorite: false,
      personalStatus: null,
      rating: null,
      privateNotes: null,
      comments: [],
    },
    defaultOwnerId: demoAdminId,
    actorId: actor?.id ?? null,
    userMap,
    deletedAt: trashDate,
  });

  const targetUserIds =
    !actor || actor.id === demoAdminId ? [demoAdminId] : [demoAdminId, actor.id];
  for (const uid of targetUserIds) {
    for (const sf of DEMO_SAVED_FILTERS) {
      const [existingSf] = await db
        .select({ id: savedFilters.id })
        .from(savedFilters)
        .where(
          and(
            eq(savedFilters.userId, uid),
            eq(savedFilters.groupId, demoGroupId),
            eq(savedFilters.name, sf.name)
          )
        )
        .limit(1);

      if (!existingSf) {
        await db.insert(savedFilters).values({
          userId: uid,
          groupId: demoGroupId,
          name: sf.name,
          criteria: sf.criteria,
        });
      }
    }
  }

  // Interacciones variadas de usuario demo y resto de cuentas para Ranking, Para ti y Plan con amigos
  for (const extra of DEMO_EXTRA_USER_INTERACTIONS) {
    const uid = userMap[extra.username];
    const pid = placeIdByName[extra.placeName];
    if (!uid || !pid) continue;
    await upsertUserInteraction(uid, pid, {
      name: extra.placeName,
      city: "",
      address: "",
      latitude: 0,
      longitude: 0,
      googleMapsUrl: "",
      priceRange: "€",
      notes: "",
      occasions: [],
      tags: [],
      favorite: extra.favorite,
      personalStatus: extra.personalStatus,
      rating: extra.rating,
      privateNotes: extra.privateNotes,
    });
  }

  // Sembrar grupos adicionales con distintos propietarios, invitaciones, solicitudes y encuestas
  let totalGroupPlacesCount = DEMO_PLACES.length;
  for (const extraGroup of DEMO_EXTRA_GROUPS) {
    const groupOwnerId = userMap[extraGroup.ownerUsername] ?? demoAdminId;
    const [existingExtraGroup] = await db
      .select({ id: sharingGroups.id })
      .from(sharingGroups)
      .where(eq(sharingGroups.name, extraGroup.name))
      .limit(1);

    let extraGroupId: string;
    if (existingExtraGroup) {
      extraGroupId = existingExtraGroup.id;
    } else {
      const [createdExtra] = await db
        .insert(sharingGroups)
        .values({
          name: extraGroup.name,
          icon: extraGroup.icon,
          description: extraGroup.description,
          ownerUserId: groupOwnerId,
          requireJoinApproval: Boolean(extraGroup.requireJoinApproval),
        })
        .returning({ id: sharingGroups.id });
      extraGroupId = createdExtra.id;
    }

    groupIdByName[extraGroup.name] = extraGroupId;
    placeIdByGroupAndName[extraGroup.name] = {};

    const extraScopeKey = buildScopeKey(extraGroupId, groupOwnerId);
    await ensureDefaultOccasionsForScope(extraScopeKey);

    for (const member of extraGroup.members) {
      const memberId = member.username === "admin" ? demoAdminId : userMap[member.username];
      if (!memberId) continue;
      await db
        .insert(sharingGroupMembers)
        .values({ groupId: extraGroupId, userId: memberId, role: member.role })
        .onConflictDoNothing();
    }
    if (actor && actor.id !== demoAdminId) {
      await db
        .insert(sharingGroupMembers)
        .values({ groupId: extraGroupId, userId: actor.id, role: "admin" })
        .onConflictDoNothing();
    }

    for (const placeItem of extraGroup.places) {
      const { placeId, inserted } = await seedDemoPlaceWithDetails({
        groupId: extraGroupId,
        scopeKey: extraScopeKey,
        item: placeItem,
        defaultOwnerId: groupOwnerId,
        actorId: actor?.id ?? null,
        userMap,
      });
      if (inserted) insertedCount++;
      placeIdByGroupAndName[extraGroup.name][placeItem.name] = placeId;
    }
    totalGroupPlacesCount += extraGroup.places.length;

    if (extraGroup.invite) {
      const [existingInvite] = await db
        .select({ id: groupInvitations.id })
        .from(groupInvitations)
        .where(eq(groupInvitations.token, extraGroup.invite.token))
        .limit(1);
      if (!existingInvite) {
        await db.insert(groupInvitations).values({
          groupId: extraGroupId,
          token: extraGroup.invite.token,
          createdById: groupOwnerId,
          maxUses: extraGroup.invite.maxUses,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        });
      }
    }

    if (extraGroup.pendingJoinRequests) {
      for (const reqUsername of extraGroup.pendingJoinRequests) {
        const reqUid = userMap[reqUsername];
        if (!reqUid) continue;
        const [existingReq] = await db
          .select({ id: groupJoinRequests.id })
          .from(groupJoinRequests)
          .where(
            and(
              eq(groupJoinRequests.groupId, extraGroupId),
              eq(groupJoinRequests.userId, reqUid),
              eq(groupJoinRequests.status, "pending")
            )
          )
          .limit(1);
        if (!existingReq) {
          await db.insert(groupJoinRequests).values({
            groupId: extraGroupId,
            userId: reqUid,
            status: "pending",
          });
        }
      }
    }

    if (extraGroup.savedFilters) {
      for (const sf of extraGroup.savedFilters) {
        const [existingSf] = await db
          .select({ id: savedFilters.id })
          .from(savedFilters)
          .where(
            and(
              eq(savedFilters.userId, groupOwnerId),
              eq(savedFilters.groupId, extraGroupId),
              eq(savedFilters.name, sf.name)
            )
          )
          .limit(1);
        if (!existingSf) {
          await db.insert(savedFilters).values({
            userId: groupOwnerId,
            groupId: extraGroupId,
            name: sf.name,
            criteria: sf.criteria,
          });
        }
      }
    }

    if (extraGroup.poll) {
      await seedDemoPollForGroup({
        groupId: extraGroupId,
        poll: extraGroup.poll,
        placeIdByName: placeIdByGroupAndName[extraGroup.name],
        userMap,
        fallbackUserId: groupOwnerId,
      });
    }
  }

  // Sembrar Mapas Personales privados de admin y demo para mostrar aislamiento de espacios
  const personalPlaceIdByOwner: Record<string, Record<string, string>> = {
    admin: {},
    demo: {},
  };
  for (const personalItem of DEMO_PERSONAL_PLACES) {
    const ownerId =
      personalItem.ownerUsername === "admin" ? demoAdminId : userMap["demo"];
    if (!ownerId) continue;

    const personalScope = buildScopeKey(null, ownerId);
    await ensureDefaultOccasionsForScope(personalScope);

    const { placeId } = await seedDemoPlaceWithDetails({
      groupId: null,
      scopeKey: personalScope,
      item: personalItem,
      defaultOwnerId: ownerId,
      userMap,
    });
    personalPlaceIdByOwner[personalItem.ownerUsername][personalItem.name] = placeId;
  }

  // Habilitar la sección pública Explorar en la demo para mostrar listas y votos comunitarios
  await upsertAppSetting("explore_lists_enabled", "true");

  // Sembrar listas: Modo Viaje + Guías públicas multiusuario y multigrupo (/explore y /guide/*), Autolistas y Mapas Personales
  const nowMs = Date.now();
  const demoListsSpec: Array<{
    groupName: string | null;
    ownerUsername: string;
    name: string;
    description: string;
    icon: string;
    isPublic: boolean;
    shareSlug: string | null;
    isAuto: boolean;
    filterCriteria: { selectedPrices?: string[]; selectedOccasions?: string[] } | null;
    createdAtOffsetMs: number;
    voteOffsetsHours: Array<{ username: string; hoursAgo: number }>;
    items: Array<{ placeName: string; dayLabel: string | null; note: string }>;
  }> = [
    {
      groupName: DEMO_GROUP_NAME,
      ownerUsername: "admin",
      name: "Ruta Fin de Semana en Madrid",
      description: "Itinerario por días 100 % madrileño listo para Modo Viaje, exportación GPX/PDF/ICS y enlace público.",
      icon: "🧳",
      isPublic: true,
      shareSlug: DEMO_PUBLIC_GUIDE_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 2 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "ana_demo", hoursAgo: 2 },
        { username: "luis_demo", hoursAgo: 8 },
        { username: "clara_demo", hoursAgo: 18 },
        { username: "mateo_demo", hoursAgo: 36 },
      ],
      items: [
        {
          placeName: "Taberna del Centro",
          dayLabel: "Día 1 · Centro y Tapas",
          note: "13:30 · Arrancar con vermut de grifo y croquetas",
        },
        {
          placeName: "Brasa del Norte",
          dayLabel: "Día 1 · Centro y Tapas",
          note: "21:30 · Cena reservada junto a la ventana",
        },
        {
          placeName: "Obrador Mañana",
          dayLabel: "Día 2 · Brunch y Lavapiés",
          note: "10:45 · Café de especialidad y bollería artesana",
        },
        {
          placeName: "Vermutería Argumosa",
          dayLabel: "Día 2 · Brunch y Lavapiés",
          note: "13:15 · Vermut en terraza y gildas de cierre",
        },
      ],
    },
    {
      groupName: DEMO_GROUP_NAME,
      ownerUsername: "admin",
      name: "Top Tapas Económicas (< 20 €)",
      description: "Autolista inteligente que agrupa sitios de tapear por debajo de 20 €.",
      icon: "⚡",
      isPublic: false,
      shareSlug: null,
      isAuto: true,
      filterCriteria: {
        selectedPrices: ["€"],
        selectedOccasions: ["tapear"],
      },
      createdAtOffsetMs: 5 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [],
      items: [],
    },
    {
      groupName: DEMO_GROUP_NAME,
      ownerUsername: "clara_demo",
      name: "Escapada Internacional",
      description: "Selección de favoritos en Europa y Asia para próximos viajes.",
      icon: "🌍",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_INTERNATIONAL_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 14 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "ana_demo", hoursAgo: 18 },
        { username: "luis_demo", hoursAgo: 72 },
        { username: "mateo_demo", hoursAgo: 140 },
        { username: "sofia_demo", hoursAgo: 220 },
        { username: "demo", hoursAgo: 310 },
      ],
      items: [
        { placeName: "Bistró Montmartre", dayLabel: null, note: "París · Cena bistró clásica" },
        { placeName: "Trattoria del Ponte", dayLabel: null, note: "Roma · Pasta fresca Trastevere" },
        { placeName: "Casa do Fado", dayLabel: null, note: "Lisboa · Bacalao con música en directo" },
        { placeName: "Ramen Shibuya", dayLabel: null, note: "Tokio · Caldo tonkotsu 18h" },
      ],
    },
    {
      groupName: DEMO_GROUP_NAME,
      ownerUsername: "sofia_demo",
      name: "Ruta Costera: Valencia, Sevilla y Málaga",
      description: "Recorrido mediterráneo y andaluz entre arroces frente al mar, frituras y coctelería.",
      icon: "🏖️",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_COAST_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 5 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "ana_demo", hoursAgo: 1 },
        { username: "clara_demo", hoursAgo: 2 },
        { username: "luis_demo", hoursAgo: 4 },
      ],
      items: [
        {
          placeName: "Arrocería Costa",
          dayLabel: "Día 1 · Valencia",
          note: "14:00 · Arroz seco a la leña junto al puerto",
        },
        {
          placeName: "Patio del Sur",
          dayLabel: "Día 2 · Sevilla",
          note: "13:30 · Tapas andaluzas con vistas al Guadalquivir",
        },
        {
          placeName: "Chiringuito Horizonte",
          dayLabel: "Día 3 · Málaga",
          note: "14:15 · Espetos recién hechos sobre la arena",
        },
        {
          placeName: "Coctelería Nocturna",
          dayLabel: "Día 3 · Málaga",
          note: "23:00 · Cócteles de autor en terraza",
        },
      ],
    },
    {
      groupName: DEMO_GROUP_NAME,
      ownerUsername: "mateo_demo",
      name: "Sabores del Mundo y Tapeo Informal",
      description: "Tacos al pastor, smash burgers y brasa argentina para noches sin etiqueta.",
      icon: "🌮",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_WORLD_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 120 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [{ username: "sofia_demo", hoursAgo: 2160 }],
      items: [
        { placeName: "Taquería Alameda", dayLabel: null, note: "CDMX · Tacos al pastor" },
        { placeName: "Parrilla del Obelisco", dayLabel: null, note: "Buenos Aires · Ojo de bife" },
        { placeName: "Market Kitchen Soho", dayLabel: null, note: "Londres · Platos para compartir" },
        { placeName: "La Esquina Urbana", dayLabel: null, note: "Valencia · Smash burgers" },
      ],
    },
    {
      groupName: "Ruta Gastronómica España",
      ownerUsername: "ana_demo",
      name: "Tesoros Gastronómicos por España",
      description: "De León a Cádiz pasando por Córdoba y A Coruña: tapas míticas y producto local.",
      icon: "🇪🇸",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_SPAIN_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 9 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "admin", hoursAgo: 6 },
        { username: "demo", hoursAgo: 14 },
        { username: "luis_demo", hoursAgo: 40 },
        { username: "clara_demo", hoursAgo: 90 },
        { username: "mateo_demo", hoursAgo: 140 },
        { username: "sofia_demo", hoursAgo: 190 },
      ],
      items: [
        { placeName: "Bodega Barrio Húmedo", dayLabel: "Día 1 · León", note: "Cecina y tapas en barra" },
        { placeName: "Pulpería Ría Alta", dayLabel: "Día 2 · A Coruña", note: "Pulpo á feira y Albariño" },
        { placeName: "Taberna Patio Blanco", dayLabel: "Día 3 · Córdoba", note: "Salmorejo en patio interior" },
        { placeName: "Freiduría La Caleta", dayLabel: "Día 4 · Cádiz", note: "Bienmesabe junto al mar" },
      ],
    },
    {
      groupName: "Ruta Gastronómica España",
      ownerUsername: "ana_demo",
      name: "Tapeo Regional (< 20 €)",
      description: "Autolista dinámica del grupo con paradas económicas para tapear.",
      icon: "⚡",
      isPublic: false,
      shareSlug: null,
      isAuto: true,
      filterCriteria: {
        selectedPrices: ["€"],
        selectedOccasions: ["tapear"],
      },
      createdAtOffsetMs: 7 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [],
      items: [],
    },
    {
      groupName: "Viajeros Foodie & Brunch",
      ownerUsername: "clara_demo",
      name: "Cafés y Brunch por Europa y Kioto",
      description: "Tostadores independientes, cafés históricos y mesas dulces para mañanas sin prisa.",
      icon: "☕",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_EUROPE_BRUNCH_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 1 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "sofia_demo", hoursAgo: 3 },
        { username: "mateo_demo", hoursAgo: 9 },
        { username: "ana_demo", hoursAgo: 16 },
      ],
      items: [
        { placeName: "Café Mitte Roasters", dayLabel: "Día 1 · Berlín", note: "Filtro V60 y tostadas" },
        { placeName: "Kaffeehaus Ringstrasse", dayLabel: "Día 2 · Viena", note: "Strudel tibio" },
        { placeName: "Bottega Brera", dayLabel: "Día 3 · Milán", note: "Aperitivo al atardecer" },
        { placeName: "Casa Matcha Gion", dayLabel: "Día 4 · Kioto", note: "Té matcha ceremonial" },
      ],
    },
    {
      groupName: "Mesa Especial & Vinos",
      ownerUsername: "luis_demo",
      name: "Ruta de Bodegas y Alta Cocina",
      description: "Calados subterráneos, brasa tradicional y cartas de vino para ocasiones especiales.",
      icon: "🍷",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_WINES_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 30 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "ana_demo", hoursAgo: 70 },
        { username: "clara_demo", hoursAgo: 210 },
        { username: "mateo_demo", hoursAgo: 420 },
        { username: "admin", hoursAgo: 500 },
      ],
      items: [
        { placeName: "Calado de Haro", dayLabel: null, note: "La Rioja · Cata en bodega" },
        { placeName: "Lagar del Duero", dayLabel: null, note: "Valladolid · Lechazo y Ribera" },
        { placeName: "Bistrot des Chartrons", dayLabel: null, note: "Burdeos · Orilla izquierda" },
        { placeName: "Bouchon Terreaux", dayLabel: null, note: "Lyon · Cocina lionesa" },
      ],
    },
    {
      groupName: null,
      ownerUsername: "admin",
      name: "Escapada Personal: Norte y Oporto",
      description: "Lista pública publicada desde un Mapa Personal con mis rincones favoritos del norte.",
      icon: "🧭",
      isPublic: true,
      shareSlug: DEMO_EXPLORE_PERSONAL_NORTH_SLUG,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 7 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [
        { username: "ana_demo", hoursAgo: 12 },
        { username: "clara_demo", hoursAgo: 48 },
      ],
      items: [
        { placeName: "Sidrería Monte Verde", dayLabel: "Día 1 · San Sebastián", note: "Sidrería privada" },
        { placeName: "Taberna del Pilar", dayLabel: "Día 2 · Zaragoza", note: "Parada en El Tubo" },
        { placeName: "Café Ribeira", dayLabel: "Día 3 · Oporto", note: "Vistas al puente Don Luis I" },
      ],
    },
    {
      groupName: null,
      ownerUsername: "demo",
      name: "Pendientes de Viaje",
      description: "Lista privada personal de ejemplo para organizar próximas escapadas.",
      icon: "📌",
      isPublic: false,
      shareSlug: null,
      isAuto: false,
      filterCriteria: null,
      createdAtOffsetMs: 4 * 24 * 60 * 60 * 1000,
      voteOffsetsHours: [],
      items: [
        { placeName: "Canal Bakery & Brunch", dayLabel: null, note: "Ámsterdam · Desayuno" },
        { placeName: "Asador Acueducto", dayLabel: null, note: "Segovia · Comida domingo" },
      ],
    },
  ];

  for (const spec of demoListsSpec) {
    const targetGroupId = spec.groupName === null ? null : groupIdByName[spec.groupName] ?? null;
    if (spec.groupName !== null && !targetGroupId) continue;
    const listOwnerId =
      spec.ownerUsername === "admin"
        ? demoAdminId
        : userMap[spec.ownerUsername] ?? demoAdminId;

    const [existingList] = await db
      .select({ id: placeLists.id })
      .from(placeLists)
      .where(
        targetGroupId === null
          ? and(
              isNull(placeLists.groupId),
              eq(placeLists.ownerId, listOwnerId),
              eq(placeLists.name, spec.name)
            )
          : and(eq(placeLists.groupId, targetGroupId), eq(placeLists.name, spec.name))
      )
      .limit(1);

    let listId: string;
    if (existingList) {
      listId = existingList.id;
    } else {
      let safeSlug: string | null = null;
      if (spec.shareSlug) {
        const [dupSlug] = await db
          .select({ id: placeLists.id })
          .from(placeLists)
          .where(eq(placeLists.shareSlug, spec.shareSlug))
          .limit(1);
        safeSlug = dupSlug ? null : spec.shareSlug;
      }

      const listCreatedAt = new Date(nowMs - spec.createdAtOffsetMs);
      const [createdList] = await db
        .insert(placeLists)
        .values({
          ownerId: listOwnerId,
          groupId: targetGroupId,
          name: spec.name,
          description: spec.description,
          icon: spec.icon,
          isPublic: Boolean(spec.isPublic && safeSlug),
          shareSlug: safeSlug,
          isAuto: spec.isAuto,
          filterCriteria: spec.filterCriteria,
          createdAt: listCreatedAt,
          updatedAt: listCreatedAt,
        })
        .returning({ id: placeLists.id });
      listId = createdList.id;
    }

    const scopedPlaceMap =
      spec.groupName === null
        ? personalPlaceIdByOwner[spec.ownerUsername] ?? {}
        : placeIdByGroupAndName[spec.groupName] ?? {};

    for (let pos = 0; pos < spec.items.length; pos += 1) {
      const stop = spec.items[pos];
      const stopPlaceId = scopedPlaceMap[stop.placeName];
      if (!stopPlaceId) continue;
      await db
        .insert(placeListItems)
        .values({
          listId,
          placeId: stopPlaceId,
          position: pos,
          dayLabel: stop.dayLabel,
          note: stop.note,
        })
        .onConflictDoNothing();
    }

    for (const v of spec.voteOffsetsHours) {
      const uid = v.username === "admin" ? demoAdminId : userMap[v.username];
      if (!uid) continue;
      await db
        .insert(placeListVotes)
        .values({
          listId,
          userId: uid,
          createdAt: new Date(nowMs - v.hoursAgo * 60 * 60 * 1000),
        })
        .onConflictDoNothing();
    }
  }

  // Sembrar votación abierta en vivo dentro del grupo demo principal
  await seedDemoPollForGroup({
    groupId: demoGroupId,
    poll: {
      title: DEMO_POLL_TITLE,
      allowMultiple: true,
      status: "open",
      createdByUsername: "admin",
      candidates: [
        "Taberna del Centro",
        "Brasa del Norte",
        "La Esquina Urbana",
        "Patio del Sur",
      ],
      votes: [
        { username: "ana_demo", candidate: "Taberna del Centro" },
        { username: "ana_demo", candidate: "Patio del Sur" },
        { username: "luis_demo", candidate: "Brasa del Norte" },
        { username: "clara_demo", candidate: "Taberna del Centro" },
        { username: "mateo_demo", candidate: "La Esquina Urbana" },
      ],
    },
    placeIdByName,
    userMap,
    fallbackUserId: demoAdminId,
  });

  return { count: totalGroupPlacesCount, insertedCount };
}

/**
 * Elimina exclusivamente los sitios, grupo, listas/encuestas y usuarios pertenecientes a la demo.
 */
export async function deleteDemoCore(preserveUserId?: string | null): Promise<number> {
  const allDemoPlaceNames = [
    ...DEMO_PLACES.map((p) => p.name),
    ...DEMO_EXTRA_GROUPS.flatMap((g) => g.places.map((p) => p.name)),
    ...DEMO_PERSONAL_PLACES.map((p) => p.name),
    DEMO_TRASH_PLACE_NAME,
    ...LEGACY_DEMO_PLACE_NAMES,
  ];
  const allDemoUsernames = [
    ...DEMO_USERS.map((u) => u.username),
    ...LEGACY_DEMO_USERNAMES,
  ];
  const allDemoGroupNames = [
    DEMO_GROUP_NAME,
    ...DEMO_EXTRA_GROUPS.map((g) => g.name),
    ...LEGACY_DEMO_GROUP_NAMES,
  ];
  const demoInviteTokens = DEMO_EXTRA_GROUPS.map((g) => g.invite?.token).filter(
    (t): t is string => Boolean(t)
  );

  const demoGroups = await db
    .select({ id: sharingGroups.id })
    .from(sharingGroups)
    .where(inArray(sharingGroups.name, allDemoGroupNames));
  const demoGroupIds = demoGroups.map((g) => g.id);

  const existingDemoPlaces = await db
    .select({ id: places.id })
    .from(places)
    .where(
      demoGroupIds.length > 0
        ? or(inArray(places.name, allDemoPlaceNames), inArray(places.groupId, demoGroupIds))
        : inArray(places.name, allDemoPlaceNames)
    );

  const demoPlaceIds = existingDemoPlaces.map((p) => p.id);

  if (demoPlaceIds.length > 0) {
    await db
      .delete(placeMatchDismissals)
      .where(
        or(
          inArray(placeMatchDismissals.placeAId, demoPlaceIds),
          inArray(placeMatchDismissals.placeBId, demoPlaceIds)
        )
      );
    await db.delete(placeLocations).where(inArray(placeLocations.placeId, demoPlaceIds));
    await db.delete(placeListItems).where(inArray(placeListItems.placeId, demoPlaceIds));
    await db.delete(groupPollOptions).where(inArray(groupPollOptions.placeId, demoPlaceIds));
    await db.delete(placeOccasions).where(inArray(placeOccasions.placeId, demoPlaceIds));
    await db.delete(placeTags).where(inArray(placeTags.placeId, demoPlaceIds));
    await db.delete(userPlaces).where(inArray(userPlaces.placeId, demoPlaceIds));
    await db.delete(placeDishes).where(inArray(placeDishes.placeId, demoPlaceIds));
    await db.delete(placeComments).where(inArray(placeComments.placeId, demoPlaceIds));
    await db.delete(places).where(inArray(places.id, demoPlaceIds));
  }

  if (demoGroupIds.length > 0) {
    await db.delete(groupPolls).where(inArray(groupPolls.groupId, demoGroupIds));
    await db.delete(placeLists).where(inArray(placeLists.groupId, demoGroupIds));
    await db.delete(savedFilters).where(inArray(savedFilters.groupId, demoGroupIds));
  }
  await db.delete(placeLists).where(inArray(placeLists.shareSlug, [...ALL_DEMO_GUIDE_SLUGS]));
  if (demoInviteTokens.length > 0) {
    await db
      .delete(groupInvitations)
      .where(inArray(groupInvitations.token, demoInviteTokens));
  }

  const existingDemoUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.username, allDemoUsernames));

  const demoUserIds = existingDemoUsers
    .map((u) => u.id)
    .filter((id) => id !== preserveUserId);

  if (demoUserIds.length > 0) {
    await db.delete(placeLists).where(inArray(placeLists.ownerId, demoUserIds));
    await db.delete(groupJoinRequests).where(inArray(groupJoinRequests.userId, demoUserIds));
    await db.delete(placeListVotes).where(inArray(placeListVotes.userId, demoUserIds));
    await db.delete(placeComments).where(inArray(placeComments.userId, demoUserIds));
    await db.delete(userPlaces).where(inArray(userPlaces.userId, demoUserIds));
    await db.delete(sharingGroupMembers).where(inArray(sharingGroupMembers.userId, demoUserIds));
    await db.delete(savedFilters).where(inArray(savedFilters.userId, demoUserIds));
    await db.delete(users).where(inArray(users.id, demoUserIds));
  }

  const [demoAdminAccount] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, DEFAULT_DEMO_ADMIN.email))
    .limit(1);

  if (demoAdminAccount && demoAdminAccount.id !== preserveUserId) {
    const remainingPlaces = await db
      .select({ id: places.id })
      .from(places)
      .where(eq(places.createdById, demoAdminAccount.id))
      .limit(1);

    if (remainingPlaces.length === 0) {
      await db.delete(placeListVotes).where(eq(placeListVotes.userId, demoAdminAccount.id));
      await db.delete(placeComments).where(eq(placeComments.userId, demoAdminAccount.id));
      await db.delete(userPlaces).where(eq(userPlaces.userId, demoAdminAccount.id));
      await db
        .delete(sharingGroupMembers)
        .where(eq(sharingGroupMembers.userId, demoAdminAccount.id));
      await db.delete(savedFilters).where(eq(savedFilters.userId, demoAdminAccount.id));
      await db.delete(users).where(eq(users.id, demoAdminAccount.id));
    }
  }

  for (const gid of demoGroupIds) {
    await db.delete(groupInvitations).where(eq(groupInvitations.groupId, gid));
    await db.delete(groupJoinRequests).where(eq(groupJoinRequests.groupId, gid));
    await db.delete(sharingGroupMembers).where(eq(sharingGroupMembers.groupId, gid));
    await db.delete(sharingGroups).where(eq(sharingGroups.id, gid));
  }

  if (preserveUserId) {
    await db
      .delete(savedFilters)
      .where(
        and(
          eq(savedFilters.userId, preserveUserId),
          inArray(savedFilters.name, [
            ...DEMO_SAVED_FILTERS.map((f) => f.name),
            ...LEGACY_SAVED_FILTER_NAMES,
          ])
        )
      );
  }

  return demoPlaceIds.length;
}

/**
 * Restablece por completo todos los datos de usuario de la instancia (modo sandbox público),
 * conservando `app_settings` para mantener la configuración de auto-reinicio.
 */
async function wipeFullInstanceCore(preserveAdminUserId?: string | null): Promise<void> {
  await db.delete(groupPollVotes);
  await db.delete(groupPollOptions);
  await db.delete(groupPolls);
  await db.delete(placeListVotes);
  await db.delete(placeListItems);
  await db.delete(placeLists);
  await db.delete(placeMatchDismissals);
  await db.delete(placeLocations);
  await db.delete(placeDishVotes);
  await db.delete(placeDishes);
  await db.delete(placeComments);
  await db.delete(placeOccasions);
  await db.delete(placeTags);
  await db.delete(occasions);
  await db.delete(tags);
  await db.delete(userPlaces);
  await db.delete(places);
  await db.delete(groupJoinRequests);
  await db.delete(groupInvitations);
  await db.delete(sharingGroupMembers);
  await db.delete(sharingGroups);
  await db.delete(invitations);
  await db.delete(savedFilters);
  await db.delete(auditLogs);

  if (preserveAdminUserId) {
    await db.delete(sessions).where(ne(sessions.userId, preserveAdminUserId));
    await db.delete(users).where(ne(users.id, preserveAdminUserId));
  } else {
    const [existingDemoAdmin] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        or(
          eq(users.username, DEFAULT_DEMO_ADMIN.username),
          eq(users.email, DEFAULT_DEMO_ADMIN.email)
        )
      )
      .limit(1);

    await db.delete(sessions);
    if (existingDemoAdmin) {
      await db.delete(users).where(ne(users.id, existingDemoAdmin.id));
    } else {
      await db.delete(users);
    }
  }
}

function safeRevalidateDemoPaths() {
  try {
    revalidatePath("/");
    revalidatePath("/explore");
    revalidatePath("/admin");
    revalidatePath("/login");
  } catch {
    /* Ignorar si se ejecuta desde temporizador fuera de un ciclo de petición Next.js */
  }
}

/**
 * Ejecuta un reinicio limpio de la demo (solo entorno demo o sandbox completo),
 * actualiza `lastResetAt` / `nextResetAt`, registra auditoría y revalida rutas.
 */
export async function executeDemoResetInternal(
  scope: DemoAutoResetScope,
  options?: {
    trigger: "auto" | "manual";
    actorUserId?: string | null;
    actorUsername?: string | null;
    intervalMinutes?: number;
    setNextFromEnabled?: boolean;
  }
): Promise<{ success: true; count: number; lastResetAt: string; nextResetAt: string | null }> {
  const trigger = options?.trigger ?? "auto";
  const currentConfig = await getDemoAutoResetConfig();
  const intervalMinutes = clampDemoResetInterval(
    options?.intervalMinutes ?? currentConfig.intervalMinutes
  );

  if (scope === "full_instance") {
    const preserveId = trigger === "manual" ? options?.actorUserId ?? null : null;
    await wipeFullInstanceCore(preserveId);
  } else {
    await deleteDemoCore(options?.actorUserId ?? null);
  }

  const seedResult = await seedDemoCore({
    actor: options?.actorUserId
      ? { id: options.actorUserId, username: options.actorUsername ?? null }
      : null,
    forceResetAdminPassword: true,
  });

  const now = new Date();
  const lastResetAt = now.toISOString();
  const shouldScheduleNext = options?.setNextFromEnabled ?? currentConfig.enabled;
  const nextResetAt = shouldScheduleNext
    ? new Date(now.getTime() + intervalMinutes * 60_000).toISOString()
    : null;

  await Promise.all([
    upsertAppSetting(SETTING_LAST_AT, lastResetAt),
    upsertAppSetting(SETTING_NEXT_AT, nextResetAt),
  ]);

  await logAudit({
    actorUserId: options?.actorUserId ?? null,
    entityType: "system",
    entityId: "demo_auto_reset",
    action: "demo_auto_reset_executed",
    metadata: {
      scope,
      trigger,
      intervalMinutes,
      placesCount: seedResult.count,
      nextResetAt,
    },
  });

  invalidateDemoAutoResetCache();
  safeRevalidateDemoPaths();

  return {
    success: true,
    count: seedResult.count,
    lastResetAt,
    nextResetAt,
  };
}

export function invalidateDemoAutoResetCache(): void {
  const state = getSchedulerState();
  state.lastCheckAtMs = 0;
}

async function runDueCheckLocked(): Promise<void> {
  const config = await getDemoAutoResetConfig();
  if (!config.enabled) return;

  const env = getEnvDemoAutoResetOverride();
  if (!config.nextResetAt) {
    if (!env.envEnabled) return;
    if (!config.lastResetAt) {
      await executeDemoResetInternal(config.scope, {
        trigger: "auto",
        intervalMinutes: config.intervalMinutes,
        setNextFromEnabled: true,
      });
      return;
    }
    const nextAt = new Date(Date.now() + config.intervalMinutes * 60_000).toISOString();
    await upsertAppSetting(SETTING_NEXT_AT, nextAt);
    return;
  }

  const nextAtMs = Date.parse(config.nextResetAt);
  if (!Number.isFinite(nextAtMs) || Date.now() < nextAtMs) return;

  await executeDemoResetInternal(config.scope, {
    trigger: "auto",
    intervalMinutes: config.intervalMinutes,
    setNextFromEnabled: true,
  });
}

/**
 * Arranca (si no lo estaba ya) el comprobador periódico en segundo plano cada 60 s
 * e invalida la caché en memoria para reflejar cambios de configuración al instante.
 */
export function syncDemoAutoResetScheduler(): void {
  const state = getSchedulerState();
  state.lastCheckAtMs = 0;

  if (!state.intervalHandle) {
    const handle = setInterval(() => {
      void ensureDemoAutoResetIfDue();
    }, 60_000);
    if (typeof handle.unref === "function") {
      handle.unref();
    }
    state.intervalHandle = handle;
  }
}

/**
 * Comprueba si ha vencido la fecha programada de reinicio automático de la demo
 * y lo ejecuta de forma exclusiva con bloqueo anti-concurrencia (`inFlightPromise`).
 */
export async function ensureDemoAutoResetIfDue(): Promise<void> {
  const state = getSchedulerState();

  if (!state.intervalHandle) {
    syncDemoAutoResetScheduler();
  }

  if (state.inFlightPromise) {
    await state.inFlightPromise;
    return;
  }

  const now = Date.now();
  if (now - state.lastCheckAtMs < 30_000) {
    return;
  }
  state.lastCheckAtMs = now;

  state.inFlightPromise = runDueCheckLocked()
    .catch((err) => {
      console.error("[DemoAutoReset] Error comprobando/reiniciando demo automática:", err);
    })
    .finally(() => {
      state.inFlightPromise = null;
    });

  await state.inFlightPromise;
}
