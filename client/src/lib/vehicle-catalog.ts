const VEHICLE_MODELS: Record<string, string[]> = {
  "Aston Martin": ["DBX", "DB12", "Vantage", "Vanquish", "DBS", "DB11"],
  Audi: ["A3", "A4", "A6", "A8 L", "Q2", "Q3", "Q5", "Q7", "Q8", "Q8 e-tron", "e-tron GT", "RS Q8"],
  Bentley: ["Bentayga", "Continental GT", "Flying Spur", "Continental GTC"],
  BMW: ["1 Series", "2 Series Gran Coupe", "3 Series", "5 Series", "7 Series", "X1", "X3", "X4", "X5", "X6", "X7", "XM", "iX1", "iX", "i4", "i5", "i7", "Z4"],
  BYD: ["Atto 3", "eMAX 7", "Seal", "Sealion 7"],
  Cadillac: ["Escalade", "Lyriq", "XT5", "XT6"],
  Chevrolet: ["Beat", "Captiva", "Cruze", "Enjoy", "Optra", "Sail", "Spark", "Tavera", "Trailblazer"],
  Citroen: ["C3", "ë-C3", "C3 Aircross", "Basalt", "C5 Aircross"],
  Datsun: ["GO", "GO+", "redi-GO"],
  Daewoo: ["Cielo", "Matiz", "Nexia"],
  Ferrari: ["296 GTB", "296 GTS", "458 Italia", "488 GTB", "812 Superfast", "F8 Tributo", "Portofino", "Roma", "SF90 Stradale"],
  Fiat: ["Abarth Punto", "Avventura", "Linea", "Palio", "Punto", "Urban Cross"],
  Force: ["Gurkha", "Trax Cruiser", "Trax Toofan", "Urbania"],
  Ford: ["EcoSport", "Endeavour", "Figo", "Fiesta", "Freestyle", "Ikon", "Mustang", "Aspire"],
  Honda: ["Accord", "Amaze", "BR-V", "Brio", "City", "Civic", "CR-V", "Elevate", "Jazz", "Mobilio", "WR-V"],
  "Hindustan Motors": ["Ambassador", "Contessa"],
  Hyundai: ["Alcazar", "Aura", "Creta", "Creta N Line", "Eon", "Exter", "Grand i10", "Grand i10 Nios", "i10", "i20", "i20 N Line", "Ioniq 5", "Kona Electric", "Santro", "Tucson", "Venue", "Venue N Line", "Verna", "Xcent"],
  Isuzu: ["D-Max", "D-Max V-Cross", "Hi-Lander", "MU-X", "S-Cab"],
  Jaguar: ["F-Pace", "F-Type", "I-Pace", "XE", "XF", "XJ"],
  Jeep: ["Compass", "Grand Cherokee", "Meridian", "Wrangler"],
  Kia: ["Carens", "Carnival", "EV6", "EV9", "Seltos", "Sonet", "Syros"],
  Lamborghini: ["Aventador", "Huracan", "Revuelto", "Urus", "Temerario"],
  "Land Rover": ["Defender", "Discovery", "Discovery Sport", "Range Rover", "Range Rover Evoque", "Range Rover Sport", "Range Rover Velar"],
  Lexus: ["ES", "LM", "LS", "LX", "NX", "RX", "UX"],
  Mahindra: ["Alturas G4", "BE 6", "Bolero", "Bolero Neo", "KUV100", "Marazzo", "Scorpio", "Scorpio Classic", "Scorpio N", "Thar", "Thar Roxx", "TUV300", "XEV 9e", "XUV 3XO", "XUV300", "XUV400", "XUV500", "XUV700", "Quanto", "Verito"],
  Maserati: ["Ghibli", "Grecale", "GranCabrio", "GranTurismo", "Levante", "Quattroporte"],
  "Maruti Suzuki": ["800", "Alto", "Alto 800", "Alto K10", "Baleno", "Brezza", "Celerio", "Ciaz", "Eeco", "Ertiga", "Fronx", "Grand Vitara", "Gypsy", "Ignis", "Invicto", "Jimny", "Kizashi", "Omni", "Ritz", "S-Cross", "S-Presso", "Swift", "Swift Dzire", "Wagon R", "XL6", "Zen"],
  McLaren: ["570S", "720S", "750S", "Artura", "GT", "GTS"],
  "Mercedes-Benz": ["A-Class Limousine", "AMG GT", "C-Class", "E-Class", "EQS", "EQE", "GLA", "GLB", "GLC", "GLE", "GLS", "G-Class", "S-Class", "Maybach GLS", "Maybach S-Class"],
  MG: ["Astor", "Comet EV", "Gloster", "Hector", "Hector Plus", "M9", "Windsor EV", "ZS EV", "Cyberster"],
  MINI: ["Cooper", "Cooper Convertible", "Cooper SE", "Countryman"],
  Mitsubishi: ["Cedia", "Lancer", "Montero", "Outlander", "Pajero", "Pajero Sport"],
  Nissan: ["Evalia", "Kicks", "Magnite", "Micra", "Sunny", "Terrano", "X-Trail"],
  Opel: ["Astra", "Corsa", "Vectra"],
  Peugeot: ["2008", "3008", "5008"],
  Porsche: ["718 Boxster", "718 Cayman", "911", "Cayenne", "Macan", "Panamera", "Taycan"],
  Renault: ["Captur", "Duster", "Fluence", "Kiger", "Kwid", "Lodgy", "Triber"],
  "Rolls-Royce": ["Cullinan", "Dawn", "Ghost", "Phantom", "Spectre", "Wraith"],
  Skoda: ["Fabia", "Karoq", "Kodiaq", "Kylaq", "Laura", "Octavia", "Rapid", "Slavia", "Superb", "Yeti", "Kushaq"],
  SsangYong: ["Rexton", "Rodius", "Tivoli"],
  Tata: ["Altroz", "Aria", "Bolt", "Curvv", "Harrier", "Hexa", "Indica", "Indigo", "Nexon", "Nano", "Punch", "Safari", "Sierra", "Sumo", "Tiago", "Tigor", "Zest"],
  Toyota: ["Camry", "Corolla Altis", "Etios", "Fortuner", "Glanza", "Grand Highlander", "Hilux", "Innova Crysta", "Innova Hycross", "Land Cruiser 300", "Legender", "Rumion", "Taisor", "Urban Cruiser", "Urban Cruiser Hyryder", "Vellfire", "Yaris"],
  Volkswagen: ["Ameo", "Golf GTI", "Jetta", "Passat", "Polo", "Taigun", "Tiguan", "T-Roc", "Vento", "Virtus"],
  Volvo: ["C40 Recharge", "EX30", "EX40", "S60", "S90", "XC40", "XC60", "XC90"],
  "Force Motors": ["Gurkha", "Trax Cruiser", "Trax Toofan", "Urbania"],
  "Ashok Leyland": ["Dost", "Partner", "Stile", "Bada Dost"],
  Eicher: ["Pro 2049", "Pro 2059", "Pro 2095", "Pro 3015"],
  "BharatBenz": ["1017", "1217", "1417", "1617", "2823"],
  Premier: ["118 NE", "Padmini", "Rio"],
  Rover: ["75", "Freelander"],
};

export const VEHICLE_MAKES = Object.keys(VEHICLE_MODELS).sort((a, b) => a.localeCompare(b));
export const VEHICLE_SUGGESTION_LIMIT = 8;

export interface SavedVehicleEntry {
  make?: string | null;
  model?: string | null;
}

const normalizeVehicleName = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

const uniqueSorted = (values: string[]) => {
  const byNormalizedName = new Map<string, string>();
  for (const value of values) {
    const cleaned = value.trim().replace(/\s+/g, " ");
    const key = normalizeVehicleName(cleaned);
    if (key && !byNormalizedName.has(key)) byNormalizedName.set(key, cleaned);
  }
  return Array.from(byNormalizedName.values()).sort((a, b) => a.localeCompare(b));
};

export function getVehicleModels(make: string): string[] {
  const matchingMake = VEHICLE_MAKES.find(
    (knownMake) => knownMake.toLocaleLowerCase() === String(make || "").trim().toLocaleLowerCase(),
  );
  return matchingMake ? [...VEHICLE_MODELS[matchingMake]].sort((a, b) => a.localeCompare(b)) : [];
}

export function getVehicleMakeOptions(savedVehicles: SavedVehicleEntry[] = []): string[] {
  return uniqueSorted([...VEHICLE_MAKES, ...savedVehicles.map((vehicle) => String(vehicle.make || ""))]);
}

export function getVehicleModelOptions(
  make: string,
  savedVehicles: SavedVehicleEntry[] = [],
): string[] {
  const normalizedMake = make.trim().toLocaleLowerCase();
  const savedModels = savedVehicles
    .filter((vehicle) => String(vehicle.make || "").trim().toLocaleLowerCase() === normalizedMake)
    .map((vehicle) => String(vehicle.model || ""));
  return uniqueSorted([...getVehicleModels(make), ...savedModels]);
}

export function searchVehicleOptions(
  options: string[],
  query: string,
  limit = VEHICLE_SUGGESTION_LIMIT,
): string[] {
  const search = String(query || "").trim().toLocaleLowerCase();
  const uniqueOptions = uniqueSorted(options);
  const ranked = search
    ? uniqueOptions.filter((option) => option.toLocaleLowerCase().includes(search))
      .sort((a, b) => {
        const aStarts = a.toLocaleLowerCase().startsWith(search);
        const bStarts = b.toLocaleLowerCase().startsWith(search);
        return Number(bStarts) - Number(aStarts) || a.localeCompare(b);
      })
    : uniqueOptions;
  return ranked.slice(0, Math.max(0, limit));
}
