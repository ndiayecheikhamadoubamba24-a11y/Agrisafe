#!/usr/bin/env python3
"""Compare des règles d'alerte sur les relevés horaires de la station de Kolda (NOAA, n° 61698).

    python3 scripts/calibrage_seuils.py                 # 2020 à 2025
    python3 scripts/calibrage_seuils.py --red 40 --jump 4

Mêmes formules que api/app/Domain/Risk/HeatIndex.php et AlertPlanner.php. Aucune dépendance.
"""
import argparse
import csv
import io
import math
import urllib.request
from collections import defaultdict
from datetime import date, timedelta

URL = "https://noaa-global-hourly-pds.s3.amazonaws.com/{year}/{station}.csv"
REJECTED = set("2367")  # codes qualité NOAA : valeur suspecte ou fausse


def heat_index(temp_c, humidity):
    t = temp_c * 9 / 5 + 32
    r = humidity
    if t < 80 or r < 40:
        hi = 0.5 * (t + 61 + (t - 68) * 1.2 + r * 0.094)
    else:
        hi = (-42.379 + 2.04901523 * t + 10.14333127 * r - 0.22475541 * t * r - 0.00683783 * t * t
              - 0.05481717 * r * r + 0.00122874 * t * t * r + 0.00085282 * t * r * r - 0.00000199 * t * t * r * r)
    return (hi - 32) * 5 / 9


def humidity(temp_c, dew_c):
    """Humidité relative tirée du point de rosée (formule de Magnus)."""
    pressure = lambda t: math.exp(17.625 * t / (243.04 + t))
    return min(100, 100 * pressure(dew_c) / pressure(temp_c))


def daily_max(station, years):
    hours = defaultdict(dict)
    for year in years:
        with urllib.request.urlopen(URL.format(year=year, station=station), timeout=60) as response:
            for row in csv.DictReader(io.TextIOWrapper(response, "utf-8")):
                (t, tq), (d, dq) = row["TMP"].split(","), row["DEW"].split(",")
                hour = int(row["DATE"][11:13])
                if "+9999" in (t, d) or tq in REJECTED or dq in REJECTED or not 6 <= hour <= 18:
                    continue
                t, d = int(t) / 10, int(d) / 10
                hours[date.fromisoformat(row["DATE"][:10])][hour] = heat_index(t, humidity(t, d))
    # Un jour compte s'il a au moins 3 relevés, dont un entre 12 h et 16 h.
    return {day: max(h.values()) for day, h in hours.items() if len(h) >= 3 and any(12 <= k <= 16 for k in h)}


def is_rising(day, days, a):
    week = [days[p] for n in range(1, 8) if (p := day - timedelta(n)) in days]
    if days[day] < a.orange:
        return False
    if len(week) < 3:
        return True
    return days[day] >= sum(week) / len(week) + a.jump or (days[day] >= a.red and max(week) < a.red)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--station", default="61698099999")
    p.add_argument("--years", type=int, nargs=2, default=[2020, 2025])
    p.add_argument("--orange", type=float, default=32)
    p.add_argument("--red", type=float, default=39)
    p.add_argument("--jump", type=float, default=3)
    a = p.parse_args()
    days = daily_max(a.station, range(a.years[0], a.years[1] + 1))
    print("mois | jours | indice médian | rouge le matin | veille, ancienne règle | veille, nouvelle règle")
    for month in [*range(1, 13), 0]:
        chosen = [d for d in days if month in (0, d.month)]
        if not chosen:
            continue
        share = lambda test: f"{100 * sum(test(d) for d in chosen) / len(chosen):.0f} %"
        median = sorted(days[d] for d in chosen)[len(chosen) // 2]
        print(f"{month or 'an':>4} | {len(chosen):5} | {median:13.1f} | {share(lambda d: days[d] >= a.red):>14} | "
              f"{share(lambda d: days[d] >= a.orange):>22} | {share(lambda d: is_rising(d, days, a)):>22}")


if __name__ == "__main__":
    main()
