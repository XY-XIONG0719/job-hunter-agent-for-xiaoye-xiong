export const region = 'Paris & Île-de-France';
export const roles = ['Digital Marketing', 'Brand Marketing', 'Marketing', 'E-commerce'];
export const preference = 'Internship / Stage · March 2027 · 6 months preferred';

export function inRegion(place: string) {
  return /\bparis\b|[iî]le[- ]de[- ]france|hauts-de-seine|val-de-marne|seine-saint-denis|essonne|yvelines|seine-et-marne|val.d.oise|\b(?:75|77|78|91|92|93|94|95)\d{3}\b|boulogne-billancourt|levallois|puteaux|courbevoie|nanterre|la défense|issy-les-moulineaux|saint-denis|montreuil|versailles|neuilly-sur-seine/i.test(place);
}

export function isInternship(job: { contractType: string }) {
  return /\b(stage|intern|internship|stagiaire)\b/i.test(job.contractType);
}
