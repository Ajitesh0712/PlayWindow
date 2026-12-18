"""Static reference data for Delhi NCR.

These are *place metadata* (names and approximate coordinates), never environmental
readings. They are used:
  * to offer quick-pick localities in the location search,
  * as a labelled fallback list of parks/grounds when OpenStreetMap's Overpass API
    is unavailable,
  * to show the positions of CPCB/DPCC/state-board continuous monitoring stations
    when no live CPCB feed is configured.

Coordinates are approximate (to roughly 100–500 m) and are flagged as such in the UI.
"""

NCR_BBOX = {"south": 28.20, "west": 76.80, "north": 28.95, "east": 77.60}

LOCALITIES = [
    {"name": "Connaught Place", "area": "New Delhi", "lat": 28.6315, "lon": 77.2167},
    {"name": "India Gate", "area": "New Delhi", "lat": 28.6129, "lon": 77.2295},
    {"name": "Lodhi Colony", "area": "New Delhi", "lat": 28.5900, "lon": 77.2210},
    {"name": "Hauz Khas", "area": "South Delhi", "lat": 28.5494, "lon": 77.2001},
    {"name": "Saket", "area": "South Delhi", "lat": 28.5245, "lon": 77.2066},
    {"name": "Vasant Kunj", "area": "South Delhi", "lat": 28.5200, "lon": 77.1590},
    {"name": "Dwarka", "area": "South West Delhi", "lat": 28.5921, "lon": 77.0460},
    {"name": "Janakpuri", "area": "West Delhi", "lat": 28.6219, "lon": 77.0878},
    {"name": "Rohini", "area": "North West Delhi", "lat": 28.7383, "lon": 77.0822},
    {"name": "Pitampura", "area": "North West Delhi", "lat": 28.7034, "lon": 77.1318},
    {"name": "Civil Lines", "area": "North Delhi", "lat": 28.6814, "lon": 77.2226},
    {"name": "Mayur Vihar", "area": "East Delhi", "lat": 28.6077, "lon": 77.2940},
    {"name": "Laxmi Nagar", "area": "East Delhi", "lat": 28.6304, "lon": 77.2777},
    {"name": "Noida Sector 18", "area": "Noida", "lat": 28.5708, "lon": 77.3261},
    {"name": "Noida Sector 62", "area": "Noida", "lat": 28.6270, "lon": 77.3650},
    {"name": "Greater Noida", "area": "Greater Noida", "lat": 28.4744, "lon": 77.5040},
    {"name": "Indirapuram", "area": "Ghaziabad", "lat": 28.6415, "lon": 77.3710},
    {"name": "Ghaziabad", "area": "Ghaziabad", "lat": 28.6692, "lon": 77.4538},
    {"name": "Cyber City", "area": "Gurugram", "lat": 28.4950, "lon": 77.0895},
    {"name": "Sohna Road", "area": "Gurugram", "lat": 28.4089, "lon": 77.0417},
    {"name": "Gurugram Sector 29", "area": "Gurugram", "lat": 28.4672, "lon": 77.0627},
    {"name": "Faridabad", "area": "Faridabad", "lat": 28.4089, "lon": 77.3178},
]

CURATED_PLACES = [
    {"id": "cur-lodhi", "name": "Lodhi Garden", "kind": "park", "lat": 28.5931, "lon": 77.2197},
    {"id": "cur-nehru-park", "name": "Nehru Park, Chanakyapuri", "kind": "park", "lat": 28.5848, "lon": 77.1873},
    {"id": "cur-deer-park", "name": "Deer Park, Hauz Khas", "kind": "park", "lat": 28.5559, "lon": 77.1993},
    {"id": "cur-sunder", "name": "Sunder Nursery", "kind": "park", "lat": 28.5934, "lon": 77.2448},
    {"id": "cur-garden-5", "name": "Garden of Five Senses", "kind": "park", "lat": 28.5134, "lon": 77.1977},
    {"id": "cur-sanjay-van", "name": "Sanjay Van", "kind": "park", "lat": 28.5384, "lon": 77.1770},
    {"id": "cur-buddha", "name": "Buddha Jayanti Park", "kind": "park", "lat": 28.6205, "lon": 77.1802},
    {"id": "cur-japanese", "name": "Japanese Park, Rohini", "kind": "park", "lat": 28.7176, "lon": 77.1145},
    {"id": "cur-jln", "name": "Jawaharlal Nehru Stadium", "kind": "sports", "lat": 28.5803, "lon": 77.2339},
    {"id": "cur-siri-fort", "name": "Siri Fort Sports Complex", "kind": "sports", "lat": 28.5528, "lon": 77.2165},
    {"id": "cur-dhyanchand", "name": "Major Dhyan Chand National Stadium", "kind": "sports", "lat": 28.6113, "lon": 77.2374},
    {"id": "cur-yamuna-sports", "name": "Yamuna Sports Complex", "kind": "sports", "lat": 28.6575, "lon": 77.3021},
    {"id": "cur-dwarka-sports", "name": "Dwarka Sports Complex", "kind": "sports", "lat": 28.5785, "lon": 77.0596},
    {"id": "cur-okhla-bird", "name": "Okhla Bird Sanctuary", "kind": "park", "lat": 28.5543, "lon": 77.3051},
    {"id": "cur-noida-botanical", "name": "Noida Botanical Garden", "kind": "park", "lat": 28.5640, "lon": 77.3346},
    {"id": "cur-aravali-gurugram", "name": "Aravali Biodiversity Park, Gurugram", "kind": "park", "lat": 28.4813, "lon": 77.1071},
    {"id": "cur-leisure-valley", "name": "Leisure Valley Park, Gurugram", "kind": "park", "lat": 28.4720, "lon": 77.0690},
    {"id": "cur-swarna-jayanti", "name": "Swarna Jayanti Park, Indirapuram", "kind": "park", "lat": 28.6380, "lon": 77.3650},
]

# Locations of continuous ambient air-quality monitoring stations (CPCB / DPCC /
# HSPCB / UPPCB). Approximate coordinates; no readings.
MONITORING_STATIONS = [
    {"id": "st-anand-vihar", "name": "Anand Vihar", "operator": "DPCC", "lat": 28.6469, "lon": 77.3160},
    {"id": "st-ito", "name": "ITO", "operator": "CPCB", "lat": 28.6286, "lon": 77.2410},
    {"id": "st-rk-puram", "name": "R K Puram", "operator": "DPCC", "lat": 28.5633, "lon": 77.1869},
    {"id": "st-punjabi-bagh", "name": "Punjabi Bagh", "operator": "DPCC", "lat": 28.6740, "lon": 77.1310},
    {"id": "st-mandir-marg", "name": "Mandir Marg", "operator": "DPCC", "lat": 28.6364, "lon": 77.2011},
    {"id": "st-dwarka-8", "name": "Dwarka Sector 8", "operator": "DPCC", "lat": 28.5710, "lon": 77.0719},
    {"id": "st-lodhi-road", "name": "Lodhi Road", "operator": "IMD", "lat": 28.5918, "lon": 77.2273},
    {"id": "st-igi-t3", "name": "IGI Airport (T3)", "operator": "IMD", "lat": 28.5627, "lon": 77.1180},
    {"id": "st-jln", "name": "Jawaharlal Nehru Stadium", "operator": "DPCC", "lat": 28.5802, "lon": 77.2338},
    {"id": "st-nsit-dwarka", "name": "NSIT Dwarka", "operator": "CPCB", "lat": 28.6090, "lon": 77.0325},
    {"id": "st-nehru-nagar", "name": "Nehru Nagar", "operator": "DPCC", "lat": 28.5679, "lon": 77.2505},
    {"id": "st-okhla-2", "name": "Okhla Phase-2", "operator": "DPCC", "lat": 28.5308, "lon": 77.2713},
    {"id": "st-patparganj", "name": "Patparganj", "operator": "DPCC", "lat": 28.6237, "lon": 77.2873},
    {"id": "st-rohini", "name": "Rohini", "operator": "DPCC", "lat": 28.7325, "lon": 77.1199},
    {"id": "st-wazirpur", "name": "Wazirpur", "operator": "DPCC", "lat": 28.6998, "lon": 77.1655},
    {"id": "st-jahangirpuri", "name": "Jahangirpuri", "operator": "DPCC", "lat": 28.7328, "lon": 77.1706},
    {"id": "st-sirifort", "name": "Sirifort", "operator": "CPCB", "lat": 28.5504, "lon": 77.2159},
    {"id": "st-aya-nagar", "name": "Aya Nagar", "operator": "IMD", "lat": 28.4706, "lon": 77.1099},
    {"id": "st-noida-62", "name": "Noida Sector 62", "operator": "UPPCB", "lat": 28.6245, "lon": 77.3577},
    {"id": "st-noida-125", "name": "Noida Sector 125", "operator": "UPPCB", "lat": 28.5447, "lon": 77.3231},
    {"id": "st-ghaziabad-vasundhara", "name": "Vasundhara, Ghaziabad", "operator": "UPPCB", "lat": 28.6603, "lon": 77.3573},
    {"id": "st-gurugram-vikas-sadan", "name": "Vikas Sadan, Gurugram", "operator": "HSPCB", "lat": 28.4501, "lon": 77.0263},
    {"id": "st-faridabad-16a", "name": "Sector 16A, Faridabad", "operator": "HSPCB", "lat": 28.4088, "lon": 77.3099},
]
