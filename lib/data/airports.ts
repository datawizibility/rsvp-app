/**
 * Indian airports used by the RSVP travel step. Kept as a plain list so the
 * guest form and the arrivals board agree on codes and city names.
 */
export type Airport = {
  code: string;
  city: string;
  name: string;
};

export const AIRPORTS: Airport[] = [
  { code: "DEL", city: "Delhi", name: "Indira Gandhi International" },
  { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji Maharaj International" },
  { code: "BLR", city: "Bengaluru", name: "Kempegowda International" },
  { code: "MAA", city: "Chennai", name: "Chennai International" },
  { code: "CCU", city: "Kolkata", name: "Netaji Subhas Chandra Bose International" },
  { code: "HYD", city: "Hyderabad", name: "Rajiv Gandhi International" },
  { code: "AMD", city: "Ahmedabad", name: "Sardar Vallabhbhai Patel International" },
  { code: "COK", city: "Kochi", name: "Cochin International" },
  { code: "GOI", city: "Goa", name: "Dabolim" },
  { code: "GOX", city: "Goa", name: "Mopa International" },
  { code: "PNQ", city: "Pune", name: "Pune International" },
  { code: "JAI", city: "Jaipur", name: "Jaipur International" },
  { code: "LKO", city: "Lucknow", name: "Chaudhary Charan Singh International" },
  { code: "PAT", city: "Patna", name: "Jay Prakash Narayan International" },
  { code: "IXC", city: "Chandigarh", name: "Shaheed Bhagat Singh International" },
  { code: "GAU", city: "Guwahati", name: "Lokpriya Gopinath Bordoloi International" },
  { code: "TRV", city: "Thiruvananthapuram", name: "Trivandrum International" },
  { code: "IXB", city: "Bagdogra", name: "Bagdogra" },
  { code: "SXR", city: "Srinagar", name: "Sheikh ul-Alam International" },
  { code: "ATQ", city: "Amritsar", name: "Sri Guru Ram Dass Jee International" },
  { code: "NAG", city: "Nagpur", name: "Dr. Babasaheb Ambedkar International" },
  { code: "IDR", city: "Indore", name: "Devi Ahilya Bai Holkar" },
  { code: "BHO", city: "Bhopal", name: "Raja Bhoj" },
  { code: "VNS", city: "Varanasi", name: "Lal Bahadur Shastri International" },
  { code: "RPR", city: "Raipur", name: "Swami Vivekananda" },
  { code: "RNC", city: "Ranchi", name: "Birsa Munda" },
  { code: "BBI", city: "Bhubaneswar", name: "Biju Patnaik International" },
  { code: "DIB", city: "Dibrugarh", name: "Dibrugarh" },
  { code: "IMF", city: "Imphal", name: "Bir Tikendrajit International" },
  { code: "SHL", city: "Shillong", name: "Shillong" },
  { code: "KNU", city: "Kanpur", name: "Chakeri" },
  { code: "VGA", city: "Vijayawada", name: "Vijayawada International" },
  { code: "VTZ", city: "Visakhapatnam", name: "Visakhapatnam International" },
  { code: "RAJ", city: "Rajkot", name: "Rajkot International" },
  { code: "JLR", city: "Jabalpur", name: "Dumna" },
  { code: "GWL", city: "Gwalior", name: "Rajmata Vijaya Raje Scindia" },
  { code: "JDH", city: "Jodhpur", name: "Jodhpur" },
  { code: "UDR", city: "Udaipur", name: "Maharana Pratap" },
  { code: "BDQ", city: "Vadodara", name: "Vadodara" },
  { code: "STV", city: "Surat", name: "Surat" },
  { code: "IXE", city: "Mangaluru", name: "Mangalore International" },
  { code: "CJB", city: "Coimbatore", name: "Coimbatore International" },
  { code: "TRZ", city: "Tiruchirappalli", name: "Tiruchirappalli International" },
  { code: "MDU", city: "Madurai", name: "Madurai International" },
  { code: "TIR", city: "Tirupati", name: "Tirupati" },
  { code: "HBX", city: "Hubballi", name: "Hubballi" },
  { code: "MYQ", city: "Mysuru", name: "Mysore" },
];

export const AIRPORT_CODES = new Set(AIRPORTS.map((airport) => airport.code));

export function airportByCode(code: string): Airport | undefined {
  return AIRPORTS.find((airport) => airport.code === code.toUpperCase());
}

export function cityForCode(code: string): string {
  return airportByCode(code)?.city ?? "";
}

/** Cities in alphabetical order, deduplicated (Goa has two airports). */
export const AIRPORT_CITIES = Array.from(
  new Set(AIRPORTS.map((airport) => airport.city)),
).sort((a, b) => a.localeCompare(b));
