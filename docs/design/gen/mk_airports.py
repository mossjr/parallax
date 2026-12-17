import csv, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
WANT = ['SYD', 'SCL', 'PER', 'JNB', 'MEL', 'GRU', 'LHR', 'JFK', 'LAX', 'NRT']
out = {}
with open(os.path.join(HERE, 'airports.csv'), newline='', encoding='utf-8') as f:
    for r in csv.DictReader(f):
        if r['iata_code'] in WANT and r['type'] == 'large_airport':
            out[r['iata_code']] = dict(code=r['iata_code'], icao=r['ident'], name=r['name'], city=r['municipality'], country=r['iso_country'],
                                       lat=round(float(r['latitude_deg']), 4), lon=round(float(r['longitude_deg']), 4))
short = {'SYD': 'Sydney', 'SCL': 'Santiago', 'PER': 'Perth', 'JNB': 'Johannesburg', 'MEL': 'Melbourne', 'GRU': 'São Paulo', 'LHR': 'London', 'JFK': 'New York', 'LAX': 'Los Angeles', 'NRT': 'Tokyo'}
for k, v in out.items():
    v['city_osm'] = v['city']; v['city'] = short[k]
missing = [w for w in WANT if w not in out]
print('missing', missing)
json.dump(out, open(os.path.join(HERE, 'airports_subset.json'), 'w'), ensure_ascii=False, indent=1)
print({k: (v['lat'], v['lon'], v['city_osm']) for k, v in out.items()})
