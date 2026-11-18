#!/usr/bin/env python3
"""Generate the reference-data model of Vertigo Maintenance 360 (dvac-data).

Writes one dataverse/data/<table>.dv.data.yaml per reference table. The output is
deterministic (fixed random seed): re-running the script yields the same files, so
the dvac-data plan stays empty once applied.

Tables generated: Park, ThemedZone, Manufacturer, AssetType, Certification,
PartReference, Asset, Technician.

Deferred (their alternate key contains a lookup, which dvac-data does not support):
TechnicianCertification, ParkCalendarDay.

Usage:  python3 dataverse/data-generator/generate_reference_data.py
"""
from __future__ import annotations

import json
import math
import random
import subprocess
from datetime import date, timedelta
from pathlib import Path

SEED = 20261102
# Reference date of the dataset (absence of the hero technician, etc.).
TODAY = date(2026, 11, 2)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "dataverse" / "data"

# --- Choice values (dataverse/metadata/choices.dv.metadata.yaml) -------------
CAT_RIDE, CAT_INFRA = 999610000, 999610001
ST_OPEN, ST_MAINT, ST_DOWN = 999610000, 999610001, 999610002
FAM = {"Roues": 999610000, "Freinage": 999610001, "Lift": 999610002, "Securite": 999610003,
       "Roulements": 999610004, "Cables": 999610005, "Moteurs": 999610006, "Joints": 999610007,
       "Electrique": 999610008, "Hydraulique": 999610009}
CRIT_SAFETY, CRIT_AVAIL, CRIT_COMFORT = 999610000, 999610001, 999610002
UNIT_HOURS, UNIT_CYCLES, UNIT_DAYS = 999610000, 999610001, 999610002
LVL_JUNIOR, LVL_CONF, LVL_EXPERT = 999610000, 999610001, 999610002
TS_ACTIVE, TS_ABSENT = 999610000, 999610001
ABS_SICK, ABS_LEAVE, ABS_TRAINING = 999610000, 999610001, 999610002
DOM_ELEC, DOM_MECA, DOM_HEIGHT, DOM_HYDRO, DOM_REG = 999610000, 999610001, 999610002, 999610003, 999610004

T = "tchinnin_vtgmnt_"


def ref(table: str, code: str, col: str = "tchinnin_code") -> dict:
    return {"ref": (T + table).lower(), "key": {col: code}}


# --- Parks -------------------------------------------------------------------
PARKS = [
    # code, name, city, country, lat, long, attendance, region
    ("PARC-01", "Vertigo Atlantique", "Nantes", "France", 47.22, -1.55, 2_400_000, "north"),
    ("PARC-02", "Vertigo Île-de-France", "Meaux", "France", 48.96, 2.88, 1_600_000, "north"),
    ("PARC-03", "Vertigo Brabant", "Anvers", "Belgique", 51.22, 4.40, 1_100_000, "north"),
    ("PARC-04", "Vertigo Holland", "Rotterdam", "Pays-Bas", 51.92, 4.48, 1_200_000, "north"),
    ("PARC-05", "Vertigo Rheinland", "Cologne", "Allemagne", 50.94, 6.96, 1_500_000, "north"),
    ("PARC-06", "Vertigo Bayern", "Munich", "Allemagne", 48.14, 11.58, 1_600_000, "north"),
    ("PARC-07", "Vertigo Costa Brava", "Gérone", "Espagne", 41.98, 2.82, 1_700_000, "girona"),
    ("PARC-08", "Vertigo Andalucía", "Séville", "Espagne", 37.39, -5.98, 1_400_000, "seville"),
    ("PARC-09", "Vertigo Lombardia", "Vérone", "Italie", 45.44, 10.99, 1_300_000, "north"),
    ("PARC-10", "Vertigo Lazio", "Rome", "Italie", 41.90, 12.50, 1_200_000, "north"),
    ("PARC-11", "Vertigo Alpes", "Lausanne", "Suisse", 46.52, 6.63, 900_000, "north"),
    ("PARC-12", "Vertigo Danube", "Vienne", "Autriche", 48.21, 16.37, 1_000_000, "north"),
]
YEAR = TODAY.year
SEASON = {
    "north": (date(YEAR, 4, 1), date(YEAR, 11, 1)),
    "seville": (date(YEAR, 1, 1), date(YEAR, 12, 31)),
    "girona": (date(YEAR, 3, 14), date(YEAR + 1, 1, 6)),
}

# --- Zones -------------------------------------------------------------------
# theme -> (description, colour, [(attraction name, asset type), ...])
THEMES = {
    "Les Abysses": ("Monde sous-marin et créatures des profondeurs", "#1E4E79", [
        ("Le Kraken", "TYP-01"), ("Nautilus", "TYP-13"), ("Les Méduses", "TYP-11"),
        ("Abysso-Drop", "TYP-03"), ("Le Grand Plongeon", "TYP-08"), ("Bathyscaphe", "TYP-10"),
        ("Carrousel des Hippocampes", "TYP-06"), ("Torrent Abyssal", "TYP-09")]),
    "Far West": ("Ruée vers l'or et villes de pionniers", "#B5651D", [
        ("Ruée vers l'Or", "TYP-02"), ("Le Canyon Rouge", "TYP-01"), ("Rodéo Express", "TYP-04"),
        ("Saloon Tamponneur", "TYP-12"), ("La Mine Hantée", "TYP-10"), ("Rivière Sauvage", "TYP-08"),
        ("La Diligence", "TYP-14"), ("Tornade du Désert", "TYP-15")]),
    "Cité du Futur": ("Conquête spatiale et technologies futuristes", "#5B5FC7", [
        ("Orbitron", "TYP-01"), ("Hyperloop X", "TYP-02"), ("Station Zénith", "TYP-03"),
        ("Simul'Espace", "TYP-13"), ("Les Satellites", "TYP-04"), ("Mag-Tamponneuses", "TYP-12"),
        ("Voyage Quantique", "TYP-10"), ("Roue Stellaire", "TYP-05")]),
    "Royaume des Petits": ("Univers des tout-petits et contes de fées", "#E58FB1", [
        ("Le Petit Dragon", "TYP-02"), ("Carrousel Enchanté", "TYP-06"), ("Les Tasses du Roi", "TYP-11"),
        ("Train des Lutins", "TYP-14"), ("Mini-Tamponneuses", "TYP-12"), ("La Petite Tour", "TYP-03"),
        ("Roue des Merveilles", "TYP-05"), ("Les Oiseaux Volants", "TYP-04")]),
    "Jungle Perdue": ("Temples oubliés et forêt tropicale", "#2E7D32", [
        ("Serpent de Jade", "TYP-01"), ("Rapides de l'Oubli", "TYP-09"), ("Le Temple Maudit", "TYP-10"),
        ("Les Pirogues", "TYP-08"), ("La Liane Géante", "TYP-04"), ("Le Totem", "TYP-03"),
        ("Safari Express", "TYP-14"), ("Les Singes Fous", "TYP-11")]),
    "Vieux Port": ("Port de pêche, marins et légendes de la mer", "#00838F", [
        ("Le Galion Maudit", "TYP-07"), ("La Grande Roue du Port", "TYP-05"), ("Carrousel 1900", "TYP-06"),
        ("Le Phare", "TYP-03"), ("Remous du Port", "TYP-08"), ("Tamponneuses du Quai", "TYP-12"),
        ("Le Funiculaire", "TYP-14"), ("Rafale", "TYP-15")]),
    "Contrées Nordiques": ("Vikings, fjords et mythologie nordique", "#546E7A", [
        ("Valhalla", "TYP-01"), ("Le Drakkar", "TYP-07"), ("Fjord Sauvage", "TYP-09"),
        ("Yggdrasil", "TYP-03"), ("Aurora", "TYP-04"), ("La Forge des Nains", "TYP-10"),
        ("Ronde des Valkyries", "TYP-06"), ("Le Marteau du Nord", "TYP-15")]),
    "Cité Médiévale": ("Châteaux forts, chevaliers et tournois", "#8D6E63", [
        ("Le Dragon de Pierre", "TYP-01"), ("Tournoi Tamponneur", "TYP-12"), ("Donjon des Ombres", "TYP-10"),
        ("La Catapulte", "TYP-03"), ("Ronde des Chevaliers", "TYP-06"), ("Galop Royal", "TYP-02"),
        ("La Bascule du Roi", "TYP-07"), ("Roue du Beffroi", "TYP-05")]),
    "Terres Volcaniques": ("Volcans, lave et geysers", "#D84315", [
        ("Magma", "TYP-01"), ("Éruption", "TYP-03"), ("Coulée de Lave", "TYP-08"),
        ("Le Cratère", "TYP-11"), ("Fournaise", "TYP-13"), ("Pyroclaste", "TYP-15"),
        ("Les Geysers", "TYP-09"), ("Train des Cendres", "TYP-02")]),
    "Empire Céleste": ("Palais impériaux et dragons d'Asie", "#C62828", [
        ("Dragon d'Azur", "TYP-01"), ("Lanternes Volantes", "TYP-04"), ("Pagode Vertigo", "TYP-03"),
        ("Jonques du Fleuve", "TYP-08"), ("Carrousel du Phénix", "TYP-06"), ("Palais des Esprits", "TYP-10"),
        ("Tasses de Jade", "TYP-11"), ("Roue Céleste", "TYP-05")]),
    "Village Alpin": ("Chalets, glaciers et sommets enneigés", "#4FC3F7", [
        ("Pic Vertigo", "TYP-01"), ("L'Avalanche", "TYP-02"), ("Téléphérique Fou", "TYP-04"),
        ("Le Chalet Hanté", "TYP-10"), ("Torrent Glacé", "TYP-08"), ("Train des Alpages", "TYP-14"),
        ("La Chute du Glacier", "TYP-03"), ("Carrousel Edelweiss", "TYP-06")]),
    "Désert des Pharaons": ("Égypte antique, pyramides et trésors", "#F9A825", [
        ("Le Scarabée d'Or", "TYP-01"), ("Tombeau d'Anubis", "TYP-10"), ("Sphinx-Drop", "TYP-03"),
        ("Felouques du Nil", "TYP-08"), ("Tempête de Sable", "TYP-15"), ("La Caravane", "TYP-14"),
        ("Tasses de Cléopâtre", "TYP-11"), ("Roue d'Horus", "TYP-05")]),
    "Île aux Pirates": ("Corsaires, trésors et abordages", "#6D4C41", [
        ("Le Pavillon Noir", "TYP-07"), ("Trésor Englouti", "TYP-10"), ("Abordage", "TYP-12"),
        ("Les Barils Fous", "TYP-11"), ("Rapides de la Tortue", "TYP-09"), ("Le Mât de Misaine", "TYP-03"),
        ("Cyclone des Caraïbes", "TYP-01"), ("Carrousel des Corsaires", "TYP-06")]),
    "Planète Mécanique": ("Machines à vapeur, rouages et automates", "#78909C", [
        ("Turbine", "TYP-01"), ("Engrenage", "TYP-11"), ("Piston", "TYP-03"),
        ("Steam Express", "TYP-02"), ("L'Atelier Fantôme", "TYP-10"), ("Robot-Tamponneuses", "TYP-12"),
        ("Chronosphère", "TYP-13"), ("Bielle Folle", "TYP-15")]),
    "Forêt Enchantée": ("Fées, elfes et créatures des bois", "#7CB342", [
        ("Le Vol de la Fée", "TYP-02"), ("L'Arbre Millénaire", "TYP-03"), ("Champignons Tournants", "TYP-11"),
        ("Lutins Express", "TYP-14"), ("Carrousel des Elfes", "TYP-06"), ("Rivière des Fées", "TYP-08"),
        ("L'Antre du Loup", "TYP-10"), ("Roue des Saisons", "TYP-05")]),
    "Grand Bazar": ("Souks, tapis volants et mille et une nuits", "#AD1457", [
        ("Tapis Volant", "TYP-04"), ("Djinn", "TYP-01"), ("Mille et Une Nuits", "TYP-10"),
        ("Souk Tamponneur", "TYP-12"), ("Lampe Magique", "TYP-13"), ("Caravansérail", "TYP-06"),
        ("Oasis", "TYP-09"), ("Minaret", "TYP-03")]),
}
PARC01_ZONES = ["Les Abysses", "Far West", "Cité du Futur", "Royaume des Petits", "Jungle Perdue", "Vieux Port"]

# --- Manufacturers -----------------------------------------------------------
MANUFACTURERS = [
    ("FAB-01", "Altavia Rides", "Suisse", "altavia-rides"),
    ("FAB-02", "Brenner & Söhne", "Allemagne", "brenner-soehne"),
    ("FAB-03", "Giostre Valli", "Italie", "giostre-valli"),
    ("FAB-04", "Montañas Ibéricas", "Espagne", "montanas-ibericas"),
    ("FAB-05", "Dutch Motion Systems", "Pays-Bas", "dutch-motion"),
    ("FAB-06", "Lumen Attractions", "France", "lumen-attractions"),
    ("FAB-07", "Nordkraft Engineering", "Suède", "nordkraft"),
    ("FAB-08", "Apex Dynamics", "Royaume-Uni", "apex-dynamics"),
    ("FAB-09", "Voltéo Énergie", "France", "volteo-energie"),
    ("FAB-10", "Hydrosys Europa", "Belgique", "hydrosys-europa"),
]
MANUF_SHORT = {"FAB-01": "Altavia", "FAB-02": "Brenner", "FAB-03": "Giostre Valli", "FAB-04": "Montañas",
               "FAB-05": "Dutch Motion", "FAB-06": "Lumen", "FAB-07": "Nordkraft", "FAB-08": "Apex",
               "FAB-09": "Voltéo", "FAB-10": "Hydrosys"}

# --- Asset types -------------------------------------------------------------
# code, name, category, throughput, glb, manufacturer(s), daily cycles range
ASSET_TYPES = [
    ("TYP-01", "Grand huit à looping", CAT_RIDE, 1200, "grand-huit-looping", ["FAB-01"], (300, 450)),
    ("TYP-02", "Grand huit familial", CAT_RIDE, 900, "grand-huit-familial", ["FAB-02", "FAB-01"], (350, 500)),
    ("TYP-03", "Tour de chute", CAT_RIDE, 700, "tour-de-chute", ["FAB-01"], (250, 400)),
    ("TYP-04", "Chaises volantes", CAT_RIDE, 800, "chaises-volantes", ["FAB-03"], (150, 250)),
    ("TYP-05", "Grande roue", CAT_RIDE, 600, "grande-roue", ["FAB-06"], (40, 80)),
    ("TYP-06", "Carrousel", CAT_RIDE, 700, "carrousel", ["FAB-03"], (150, 250)),
    ("TYP-07", "Bateau pirate", CAT_RIDE, 800, "bateau-pirate", ["FAB-06"], (150, 250)),
    ("TYP-08", "Bûches", CAT_RIDE, 1000, "buches", ["FAB-04"], (400, 600)),
    ("TYP-09", "Rapides en bouées", CAT_RIDE, 1500, "rapides-bouees", ["FAB-04"], (500, 800)),
    ("TYP-10", "Train fantôme", CAT_RIDE, 900, "train-fantome", ["FAB-05"], (400, 600)),
    ("TYP-11", "Tasses tournantes", CAT_RIDE, 600, "tasses-tournantes", ["FAB-03"], (150, 250)),
    ("TYP-12", "Auto-tamponneuses", CAT_RIDE, 500, "auto-tamponneuses", ["FAB-03", "FAB-06"], (100, 200)),
    ("TYP-13", "Simulateur", CAT_RIDE, 600, "simulateur", ["FAB-05"], (100, 180)),
    ("TYP-14", "Petit train", CAT_RIDE, 500, "petit-train", ["FAB-02"], (60, 120)),
    ("TYP-15", "Kamikaze", CAT_RIDE, 500, "kamikaze", ["FAB-06"], (150, 250)),
    ("TYP-16", "Poste de transformation HTA/BT", CAT_INFRA, None, None, ["FAB-09"], None),
    ("TYP-17", "Groupe électrogène", CAT_INFRA, None, None, ["FAB-09"], None),
    ("TYP-18", "Station de traitement d'eau", CAT_INFRA, None, None, ["FAB-10"], None),
    ("TYP-19", "Centrale de traitement d'air", CAT_INFRA, None, None, ["FAB-10"], None),
    ("TYP-20", "Station de pompage", CAT_INFRA, None, None, ["FAB-10"], None),
]
TYPE_BY_CODE = {t[0]: t for t in ASSET_TYPES}
# manufacturer habilitation for wheels / bearings / gearboxes of a ride type
MAKER_CERT = {"FAB-01": "HAB-FAB-ALTAVIA", "FAB-02": "HAB-FAB-BRENNER",
              "FAB-04": "HAB-FAB-MONTANAS", "FAB-05": "HAB-FAB-DUTCH"}

# --- Certifications ----------------------------------------------------------
CERTIFICATIONS = [
    ("HAB-B0", "B0", DOM_ELEC, 36), ("HAB-B1V", "B1V", DOM_ELEC, 36), ("HAB-B2V", "B2V", DOM_ELEC, 36),
    ("HAB-BR", "BR", DOM_ELEC, 36), ("HAB-BC", "BC", DOM_ELEC, 36), ("HAB-H0V", "H0V", DOM_ELEC, 36),
    ("HAB-H1V", "H1V", DOM_ELEC, 36), ("HAB-H2V", "H2V", DOM_ELEC, 36), ("HAB-HC", "HC", DOM_ELEC, 36),
    ("HAB-HAUTEUR", "Travail en hauteur", DOM_HEIGHT, 36),
    ("HAB-SAUVETAGE", "Sauvetage en hauteur", DOM_HEIGHT, 24),
    ("HAB-CORDISTE", "Cordiste CQP niveau 1", DOM_HEIGHT, 60),
    ("HAB-R486", "CACES R486 nacelle", DOM_HEIGHT, 60),
    ("HAB-R489", "CACES R489 chariot", DOM_REG, 60),
    ("HAB-ELINGUEUR", "Élingueur-pontier", DOM_MECA, 60),
    ("HAB-HYDRAULIQUE", "Hydraulique industrielle", DOM_HYDRO, 60),
    ("HAB-SOUDURE", "Soudure TIG/MIG", DOM_MECA, 24),
    ("HAB-CND-PT-MT", "CND ressuage et magnétoscopie", DOM_MECA, 60),
    ("HAB-CND-UT", "CND ultrasons", DOM_MECA, 60),
    ("HAB-CATEC", "Espace confiné (CATEC)", DOM_REG, 36),
    ("HAB-EAU", "Traitement de l'eau", DOM_HYDRO, 60),
    ("HAB-FRIGO", "Fluides frigorigènes", DOM_REG, 60),
    ("HAB-ATEX", "ATEX", DOM_REG, 36),
    ("HAB-EN13814", "Inspection réglementaire attractions (EN 13814)", DOM_REG, 12),
    ("HAB-FAB-ALTAVIA", "Habilitation Altavia Rides", DOM_MECA, 24),
    ("HAB-FAB-BRENNER", "Habilitation Brenner & Söhne", DOM_MECA, 24),
    ("HAB-FAB-MONTANAS", "Habilitation Montañas Ibéricas", DOM_MECA, 24),
    ("HAB-FAB-DUTCH", "Habilitation Dutch Motion Systems", DOM_MECA, 24),
    ("HAB-FAB-NORDKRAFT", "Habilitation Nordkraft", DOM_MECA, 24),
    ("HAB-FAB-APEX", "Habilitation Apex Dynamics", DOM_MECA, 24),
]

# --- Part families -----------------------------------------------------------
# key: (code, label, choice family, criticality, lifespan range h, price range €,
#       replacement minutes, lead time days, mesh, variants, specialist manufacturer)
FAMILIES = {
    "wheels": ("WHL", "Roue polyuréthane", "Roues", CRIT_AVAIL, (800, 1500), (180, 650), (45, 120), (7, 21), "wheels",
               ["Ø150 mm", "Ø200 mm", "Ø250 mm", "Ø300 mm"], None),
    "guide_wheels": ("GWH", "Roue de guidage", "Roues", CRIT_AVAIL, (800, 1500), (120, 420), (30, 90), (7, 21), "guide_wheels",
                     ["Ø100 mm", "Ø125 mm", "Ø150 mm"], None),
    "magnetic_brakes": ("MBR", "Frein magnétique", "Freinage", CRIT_SAFETY, (3000, 6000), (2500, 9000), (120, 300), (30, 60), "magnetic_brakes",
                        ["8 aimants", "12 aimants", "16 aimants"], "FAB-07"),
    "friction_brakes": ("FBR", "Frein à friction", "Freinage", CRIT_SAFETY, (3000, 6000), (900, 3500), (90, 240), (21, 45), "friction_brakes",
                        ["patin court", "patin long", "étrier pneumatique"], "FAB-07"),
    "lift_chain": ("LFT", "Chaîne de lift", "Lift", CRIT_SAFETY, (4000, 8000), (6000, 22000), (240, 600), (45, 90), "lift_chain",
                   ["pas 100 mm", "pas 125 mm", "pas 150 mm"], "FAB-07"),
    "anti_rollback": ("ARB", "Anti-recul", "Lift", CRIT_SAFETY, (4000, 8000), (700, 2400), (60, 180), (30, 60), "anti_rollback",
                      ["cliquet simple", "cliquet double", "silencieux magnétique"], "FAB-07"),
    "lap_bar": ("LAP", "Barre de sécurité", "Securite", CRIT_SAFETY, (5000, 10000), (1200, 4200), (60, 150), (30, 60), "lap_bar",
                ["ventrale", "ventrale renforcée", "ventrale enfant"], "FAB-08"),
    "harness": ("HRN", "Harnais", "Securite", CRIT_SAFETY, (5000, 10000), (1800, 5500), (90, 180), (30, 60), "harness",
                ["épaules standard", "épaules souple", "épaules XL"], "FAB-08"),
    "bearings": ("BRG", "Roulement", "Roulements", CRIT_AVAIL, (2000, 5000), (60, 900), (60, 180), (7, 30), "bearings",
                 ["à billes", "à rouleaux coniques", "à rotule"], None),
    "cables": ("CBL", "Câble", "Cables", CRIT_SAFETY, (3000, 6000), (800, 6000), (180, 480), (30, 75), "cables",
               ["acier Ø16 mm", "acier Ø20 mm", "acier Ø26 mm"], None),
    "motor": ("MOT", "Moteur", "Moteurs", CRIT_AVAIL, (15000, 30000), (3500, 28000), (240, 720), (45, 120), "motor",
              ["asynchrone 15 kW", "asynchrone 45 kW", "synchrone 90 kW"], None),
    "gearbox": ("GBX", "Réducteur", "Lift", CRIT_AVAIL, (10000, 20000), (2500, 15000), (240, 600), (45, 90), "gearbox",
                ["rapport 1:20", "rapport 1:40", "planétaire 1:60"], None),
    "hydraulic_cylinder": ("HYD", "Vérin hydraulique", "Hydraulique", CRIT_AVAIL, (5000, 10000), (1500, 7500), (120, 300), (30, 60), "hydraulic_cylinder",
                           ["course 300 mm", "course 600 mm", "course 900 mm"], None),
    "seals": ("SEL", "Joint", "Joints", CRIT_COMFORT, (1000, 3000), (15, 180), (20, 60), (5, 14), "seals",
              ["torique", "à lèvre", "racleur"], None),
    "sensors": ("SNS", "Capteur de position", "Electrique", CRIT_COMFORT, (8000, 15000), (120, 950), (30, 90), (10, 30), "sensors",
                ["inductif", "optique", "codeur absolu"], None),
    # infrastructure
    "breakers": ("DSJ", "Disjoncteur", "Electrique", CRIT_AVAIL, (20000, 40000), (250, 4500), (60, 180), (14, 45), None,
                 ["BT 63 A", "BT 250 A", "BT 630 A"], None),
    "hta_cells": ("HTA", "Cellule HTA", "Electrique", CRIT_AVAIL, (40000, 60000), (8000, 25000), (360, 720), (60, 120), None,
                  ["arrivée", "protection transformateur", "comptage"], None),
    "batteries": ("BAT", "Batterie", "Electrique", CRIT_AVAIL, (17000, 30000), (300, 2500), (30, 90), (7, 21), None,
                  ["12 V 100 Ah", "24 V 200 Ah", "48 V onduleur"], None),
    "filters": ("FLT", "Filtre", "Hydraulique", CRIT_COMFORT, (1000, 2000), (40, 600), (20, 60), (5, 14), None,
                ["G4", "F7", "à sable"], None),
    "pumps": ("PMP", "Pompe", "Hydraulique", CRIT_AVAIL, (15000, 30000), (1800, 12000), (180, 480), (30, 75), None,
              ["centrifuge 15 m³/h", "centrifuge 60 m³/h", "doseuse"], None),
    "belts": ("CRR", "Courroie", "Lift", CRIT_COMFORT, (3000, 6000), (30, 250), (30, 90), (5, 14), None,
              ["trapézoïdale", "crantée", "poly-V"], None),
    "exchangers": ("ECH", "Échangeur", "Hydraulique", CRIT_AVAIL, (30000, 50000), (2500, 14000), (240, 600), (45, 90), None,
                   ["à plaques", "tubulaire", "batterie froide"], None),
    "seals_infra": ("SEL", "Joint", "Joints", CRIT_COMFORT, (1000, 3000), (15, 180), (20, 60), (5, 14), None,
                    ["torique", "plat", "de bride"], None),
    "sensors_infra": ("SNS", "Capteur", "Electrique", CRIT_COMFORT, (8000, 15000), (120, 950), (30, 90), (10, 30), None,
                      ["de pression", "de température", "de niveau"], None),
}
TYPE_FAMILIES = {
    "TYP-01": ["wheels", "guide_wheels", "magnetic_brakes", "friction_brakes", "lift_chain", "anti_rollback",
               "lap_bar", "harness", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-02": ["wheels", "guide_wheels", "magnetic_brakes", "friction_brakes", "lift_chain", "anti_rollback",
               "lap_bar", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-03": ["magnetic_brakes", "cables", "harness", "bearings", "motor", "gearbox", "sensors",
               "hydraulic_cylinder", "seals"],
    "TYP-04": ["cables", "lap_bar", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"],
    "TYP-05": ["wheels", "friction_brakes", "cables", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-06": ["friction_brakes", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-07": ["wheels", "friction_brakes", "lap_bar", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder"],
    "TYP-08": ["wheels", "lift_chain", "anti_rollback", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-09": ["guide_wheels", "lift_chain", "anti_rollback", "harness", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-10": ["wheels", "guide_wheels", "friction_brakes", "lap_bar", "bearings", "motor", "sensors", "seals"],
    "TYP-11": ["friction_brakes", "bearings", "motor", "gearbox", "sensors", "seals"],
    "TYP-12": ["wheels", "cables", "bearings", "motor", "sensors", "seals"],
    "TYP-13": ["hydraulic_cylinder", "harness", "lap_bar", "bearings", "motor", "sensors", "seals"],
    "TYP-14": ["wheels", "guide_wheels", "friction_brakes", "bearings", "motor", "gearbox", "sensors"],
    "TYP-15": ["harness", "lap_bar", "friction_brakes", "bearings", "motor", "gearbox", "sensors",
               "hydraulic_cylinder", "seals"],
    "TYP-16": ["breakers", "hta_cells", "batteries", "sensors_infra", "seals_infra"],
    "TYP-17": ["batteries", "filters", "belts", "breakers", "pumps", "sensors_infra", "seals_infra"],
    "TYP-18": ["pumps", "filters", "seals_infra", "sensors_infra", "exchangers", "breakers"],
    "TYP-19": ["filters", "belts", "exchangers", "sensors_infra", "seals_infra", "breakers"],
    "TYP-20": ["pumps", "seals_infra", "sensors_infra", "breakers", "filters"],
}
REFS_PER_TYPE = 60


def required_cert(fam: str, type_code: str) -> str | None:
    maker = TYPE_BY_CODE[type_code][5][0]
    if fam in ("motor", "sensors", "sensors_infra", "breakers"):
        return "HAB-B2V"
    if fam == "hta_cells":
        return "HAB-H2V"
    if fam == "batteries":
        return "HAB-B1V"
    if fam in ("lift_chain", "cables", "anti_rollback"):
        return "HAB-HAUTEUR"
    if fam in ("hydraulic_cylinder", "pumps", "seals"):
        return "HAB-HYDRAULIQUE"
    if fam in ("magnetic_brakes", "friction_brakes"):
        return "HAB-FAB-NORDKRAFT"
    if fam in ("lap_bar", "harness"):
        return "HAB-FAB-APEX"
    if fam in ("wheels", "guide_wheels", "bearings", "gearbox"):
        return MAKER_CERT.get(maker)
    if fam == "filters" and type_code in ("TYP-18", "TYP-20"):
        return "HAB-EAU"
    if fam == "exchangers":
        return "HAB-FRIGO"
    return None  # belts, infra seals, CTA / generator filters


# --- Technician names (consistent with the park's country) -------------------
NAMES = {
    "France": (["Julien", "Camille", "Thomas", "Léa", "Nicolas", "Sarah", "Antoine", "Manon", "Maxime", "Chloé",
                "Romain", "Émilie", "Hugo", "Laura", "Kevin", "Pauline", "Mathieu", "Céline", "Yannick", "Amandine"],
               ["Lefèvre", "Moreau", "Girard", "Fontaine", "Rousseau", "Chevalier", "Garnier", "Lambert", "Bonnet",
                "Mercier", "Dupuis", "Leroy", "Gauthier", "Perrin", "Morel", "Fournier", "Caron", "Renaud", "Picard",
                "Lemaire"]),
    "Belgique": (["Lucas", "Emma", "Thibault", "Louise", "Wout", "Lotte", "Maxime", "Julie", "Pieter", "Elise"],
                 ["Peeters", "Janssens", "Maes", "Jacobs", "Mertens", "Willems", "Claes", "Goossens", "Dubois",
                  "Lambrecht"]),
    "Pays-Bas": (["Daan", "Sanne", "Bram", "Femke", "Jeroen", "Lieke", "Ruben", "Anouk", "Sven", "Iris"],
                 ["de Vries", "Bakker", "Visser", "Smit", "Meijer", "de Boer", "Mulder", "Bos", "Vos", "Dekker"]),
    "Allemagne": (["Lukas", "Anna", "Jonas", "Lena", "Felix", "Hannah", "Tobias", "Julia", "Niklas", "Katharina",
                   "Stefan", "Sophie"],
                  ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Hoffmann",
                   "Schulz", "Koch", "Richter"]),
    "Espagne": (["Javier", "Lucía", "Alejandro", "María", "Pablo", "Carmen", "Sergio", "Laura", "Diego", "Marta",
                 "Álvaro", "Elena"],
                ["García", "Fernández", "López", "Martínez", "Sánchez", "Romero", "Navarro", "Torres", "Ruiz",
                 "Moreno", "Jiménez", "Castillo"]),
    "Italie": (["Marco", "Giulia", "Luca", "Chiara", "Matteo", "Francesca", "Andrea", "Sara", "Davide", "Elena"],
               ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco"]),
    "Suisse": (["Nicolas", "Aline", "Reto", "Céline", "Fabian", "Mélanie", "Samuel", "Nadia", "Yves", "Corinne"],
               ["Favre", "Rochat", "Meier", "Bonvin", "Keller", "Perret", "Gerber", "Monnier", "Steiner", "Clerc"]),
    "Autriche": (["Florian", "Lisa", "Matthias", "Katrin", "Bernhard", "Verena", "Lukas", "Theresa", "Georg", "Magdalena"],
                 ["Gruber", "Huber", "Bauer", "Wagner", "Pichler", "Steiner", "Moser", "Mayer", "Hofer", "Leitner"]),
}
HOURLY_BASE = {"France": 38, "Belgique": 40, "Pays-Bas": 42, "Allemagne": 44, "Espagne": 32, "Italie": 33,
               "Suisse": 58, "Autriche": 42}


def slug(text: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return "".join(c if c.isalnum() else "-" for c in t).strip("-").replace("--", "-")


# --- YAML emitter ------------------------------------------------------------
def scalar(v) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, dict):
        return "{" + ", ".join(f"{k}: {scalar(x)}" for k, x in v.items()) + "}"
    return json.dumps(v, ensure_ascii=False)


def write_table(table: str, key: str, rows: list[dict], comment: str) -> None:
    logical = (T + table).lower()
    lines = [f"# {comment}", "# GENERATED by dataverse/data-generator/generate_reference_data.py — do not edit by hand.",
             f"table: {logical}", f"key: {key}", "rows:"]
    for r in rows:
        first = True
        for k, v in r.items():
            lines.append(f"  {'- ' if first else '  '}{k}: {scalar(v)}")
            first = False
    (OUT / f"{logical}.dv.data.yaml").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{logical:40s} {len(rows):5d} rows")


# --- Site layouts (3D park map) -----------------------------------------------
# The park plan (site boundary, paths, lake, zone outlines, asset positions) comes from the
# deterministic layout generator of 3d-models/src/park (TypeScript, shared with the Code App
# park map). Input: zones and assets generated here; output: 3d-models/output/parks/*.layout.json.
# The generator works in metres centred on the site; Dataverse stores the "park plane"
# (origin shifted by PLANE_ORIGIN so that every position is in 0..1000).
MODELS = ROOT / "3d-models"
LAYOUT_INPUT = MODELS / "src" / "park" / "park-input.json"
LAYOUT_OUTPUT = MODELS / "output" / "parks"
PLANE_ORIGIN = 500.0


def shift(pts):
    """Plan point(s) centred on the site → park plane (rounded to 0.1 m)."""
    if pts and isinstance(pts[0], (int, float)):
        return [round(pts[0] + PLANE_ORIGIN, 1), round(pts[1] + PLANE_ORIGIN, 1)]
    return [shift(p) for p in pts]


def apply_site_layouts(parks: list[dict], zones: list[dict], assets: list[dict]) -> None:
    """Runs the layout generator and writes its result into the park, zone and asset rows."""
    code_of = lambda row, col: row[col]["key"]["tchinnin_code"]
    payload = [{
        "code": p["tchinnin_code"], "name": p["tchinnin_name"], "city": p["tchinnin_city"],
        "zones": [{"code": z["tchinnin_code"], "name": z["tchinnin_name"], "color": z["tchinnin_color"]}
                  for z in zones if code_of(z, "tchinnin_parkid") == p["tchinnin_code"]],
        "assets": [{"code": a["tchinnin_code"], "name": a["tchinnin_name"], "type": code_of(a, "tchinnin_assettypeid"),
                    "status": a["tchinnin_statuscode"], "zone": code_of(a, "tchinnin_themedzoneid")}
                   for a in assets if code_of(a, "tchinnin_parkid") == p["tchinnin_code"]],
    } for p in parks]
    LAYOUT_INPUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    subprocess.run(["npm", "run", "--silent", "park:layout", "--", "--all"], cwd=MODELS, check=True)

    zone_by_code = {z["tchinnin_code"]: z for z in zones}
    asset_by_code = {a["tchinnin_code"]: a for a in assets}
    for p in parks:
        lay = json.loads((LAYOUT_OUTPUT / f"{p['tchinnin_code']}.layout.json").read_text(encoding="utf-8"))
        assert lay["forced"] == 0, f"{p['tchinnin_code']}: {lay['forced']} assets placed without clearance"
        site = {
            "v": 1, "origin": [PLANE_ORIGIN, PLANE_ORIGIN], "variant": lay["variant"],
            "boundary": shift(lay["boundary"]),
            "entrance": {"gate": shift(lay["entrance"]["gate"]), "inward": [round(c, 4) for c in lay["entrance"]["inward"]],
                         "plaza": shift(lay["entrance"]["plaza"])},
            "parking": shift(lay["parking"]), "road": shift(lay["road"]),
            "lake": shift(lay["lake"]) if lay["lake"] else None,
            "paths": {k: shift(v) for k, v in lay["paths"].items()},
            "zones": [{"code": z["code"], **z["kit"]} for z in lay["zones"]],
        }
        p["tchinnin_sitelayout"] = json.dumps(site, ensure_ascii=False, separators=(",", ":"))
        for z in lay["zones"]:
            row = zone_by_code[z["code"]]
            cx, cz = shift(z["center"])
            row.update({"tchinnin_positionx": cx, "tchinnin_positionz": cz,
                        "tchinnin_outline": json.dumps(shift(z["outline"]), separators=(",", ":"))})
        for a in lay["assets"]:
            row = asset_by_code[a["code"]]
            x, z = shift(a["position"])
            assert 0 <= x <= 1000 and 0 <= z <= 1000, f"{a['code']} outside the park plane"
            row.update({"tchinnin_positionx": x, "tchinnin_positionz": z, "tchinnin_rotationdegrees": float(a["rotation"])})


# --- Generation --------------------------------------------------------------
def main() -> None:
    rnd = random.Random(SEED)
    OUT.mkdir(parents=True, exist_ok=True)

    # Parks
    parks = []
    for code, name, city, country, lat, lon, att, region in PARKS:
        start, end = SEASON[region]
        parks.append({"tchinnin_code": code, "tchinnin_name": name, "tchinnin_city": city,
                      "tchinnin_country": country, "tchinnin_latitude": lat, "tchinnin_longitude": lon,
                      "tchinnin_annualattendance": att, "tchinnin_seasonstartdate": start,
                      "tchinnin_seasonenddate": end, "tchinnin_isshowcase": code == "PARC-01"})
    write_table("Park", "tchinnin_code", parks, "Parks of the Vertigo group (12)")

    # Zones: 6 per park, on a ring around the park centre (plan 0..1000)
    pool = list(THEMES)
    zones, park_zones, combos = [], {}, set()
    for p_idx, park in enumerate(PARKS):
        pcode = park[0]
        if pcode == "PARC-01":
            themes = PARC01_ZONES
        else:
            while True:
                themes = rnd.sample(pool, 6)
                if frozenset(themes) not in combos:
                    break
        combos.add(frozenset(themes))
        park_zones[pcode] = []
        offset = rnd.uniform(0, 60)
        for z_idx, theme in enumerate(themes, start=1):
            angle = math.radians(offset + (z_idx - 1) * 60)
            cx, cz = 500 + 260 * math.cos(angle), 500 + 260 * math.sin(angle)
            outline = [[round(cx + 125 * math.cos(math.radians(a)), 1), round(cz + 125 * math.sin(math.radians(a)), 1)]
                       for a in range(0, 360, 60)]
            zcode = f"ZONE-{pcode[-2:]}-{z_idx}"
            zones.append({"tchinnin_code": zcode, "tchinnin_name": theme,
                          "tchinnin_parkid": ref("Park", pcode), "tchinnin_theme": THEMES[theme][0],
                          "tchinnin_positionx": round(cx, 2), "tchinnin_positionz": round(cz, 2),
                          "tchinnin_outline": json.dumps(outline), "tchinnin_color": THEMES[theme][1]})
            park_zones[pcode].append((zcode, theme, cx, cz, angle))
    write_table("ThemedZone", "tchinnin_code", zones, "Themed zones — 6 per park (72)")

    # Manufacturers
    write_table("Manufacturer", "tchinnin_code", [
        {"tchinnin_code": c, "tchinnin_name": n, "tchinnin_country": co,
         "tchinnin_supportemail": f"support@{dom}.example"} for c, n, co, dom in MANUFACTURERS],
        "Manufacturers — all fictitious (10)")

    # Asset types
    write_table("AssetType", "tchinnin_code", [
        {"tchinnin_code": c, "tchinnin_name": n, "tchinnin_categorycode": cat,
         "tchinnin_hourlythroughput": thr, "tchinnin_modelurl": f"/models/{glb}.glb" if glb else None,
         "tchinnin_modelscale": 1.0 if glb else None} for c, n, cat, thr, glb, _m, _d in ASSET_TYPES],
        "Asset types — 15 rides + 5 infrastructure (20)")

    # Certifications
    write_table("Certification", "tchinnin_code", [
        {"tchinnin_code": c, "tchinnin_name": n, "tchinnin_domaincode": d, "tchinnin_validitymonths": v}
        for c, n, d, v in CERTIFICATIONS], "Certifications (30)")

    # Part references: 60 per type, spread over the families relevant to the type
    part_refs = []
    for tcode, tname, *_ in ASSET_TYPES:
        fams = TYPE_FAMILIES[tcode]
        per, extra = divmod(REFS_PER_TYPE, len(fams))
        type_maker = TYPE_BY_CODE[tcode][5]
        for f_idx, fam in enumerate(fams):
            fcode, label, choice, crit, life, price, minutes, lead, _mesh, variants, specialist = FAMILIES[fam]
            for n in range(1, per + (1 if f_idx < extra else 0) + 1):
                variant = variants[(n - 1) % len(variants)]
                version = (n - 1) // len(variants) + 1
                maker = specialist or type_maker[(n - 1) % len(type_maker)]
                cert = required_cert(fam, tcode)
                part_refs.append({
                    "tchinnin_code": f"REF-TYP{tcode[-2:]}-{fcode}-{n:03d}",
                    "tchinnin_name": f"{label} {variant} v{version} · {tname}",
                    "tchinnin_familycode": FAM[choice], "tchinnin_criticalitycode": crit,
                    "tchinnin_lifespan": rnd.randrange(life[0], life[1] + 1, 50),
                    "tchinnin_lifespanunitcode": UNIT_HOURS,
                    "tchinnin_unitprice": round(rnd.uniform(*price), 2),
                    "tchinnin_replacementminutes": rnd.randrange(minutes[0], minutes[1] + 1, 15),
                    "tchinnin_leadtimedays": rnd.randint(*lead),
                    "tchinnin_manufacturerid": ref("Manufacturer", maker),
                    "tchinnin_requiredcertificationid": ref("Certification", cert) if cert else None,
                })
    write_table("PartReference", "tchinnin_code", part_refs,
                f"Part references — {REFS_PER_TYPE} per asset type ({len(part_refs)})")

    # Assets: 33 rides + 67 infrastructure per park
    INFRA_MIX = [("TYP-16", 10), ("TYP-17", 6), ("TYP-18", 8), ("TYP-19", 28), ("TYP-20", 15)]
    INFRA_LABEL = {"TYP-16": "Poste HTA/BT", "TYP-17": "Groupe électrogène", "TYP-18": "Station de traitement d'eau",
                   "TYP-19": "CTA", "TYP-20": "Station de pompage"}
    assets = []
    for park in PARKS:
        pcode, pnum = park[0], park[0][-2:]
        pz = park_zones[pcode]
        # rides: 6,6,6,5,5,5 per zone
        counts = [6, 6, 6, 5, 5, 5]
        rnd.shuffle(counts)
        rides = []
        for (zcode, theme, cx, cz, _a), cnt in zip(pz, counts):
            catalogue = THEMES[theme][2]
            picks = rnd.sample(catalogue, cnt)
            if theme == "Les Abysses" and pcode == "PARC-01" and catalogue[0] not in picks:
                picks[0] = catalogue[0]
            for i, (name, tcode) in enumerate(picks):
                a = math.radians(i * 360 / cnt + rnd.uniform(-10, 10))
                r = 0 if i == 0 and cnt == 6 else 70
                if cnt == 6 and i > 0:
                    a = math.radians((i - 1) * 72 + rnd.uniform(-8, 8))
                rides.append((zcode, theme, name, tcode, cx + r * math.cos(a), cz + r * math.sin(a)))
        if not any(r[3] == "TYP-01" for r in rides):  # every park has a looping coaster
            for i, r in enumerate(rides):
                cand = [c for c in THEMES[r[1]][2] if c[1] == "TYP-01" and c[0] not in {x[2] for x in rides}]
                if cand:
                    rides[i] = (r[0], r[1], cand[0][0], "TYP-01", r[4], r[5])
                    break
        # infrastructure on the periphery, in the angular sector of its zone
        infra = []
        idx = 0
        n_infra = sum(c for _, c in INFRA_MIX)
        types = [t for t, c in INFRA_MIX for _ in range(c)]
        rnd.shuffle(types)
        seq = {}
        base_angle = pz[0][4] - math.radians(30)
        for k, tcode in enumerate(types):
            a = base_angle + 2 * math.pi * k / n_infra
            radius = 435 if k % 2 == 0 else 470
            zone = pz[int(((a - base_angle) % (2 * math.pi)) // math.radians(60)) % 6]
            seq[(tcode, zone[0])] = seq.get((tcode, zone[0]), 0) + 1
            infra.append((zone[0], zone[1], tcode, seq[(tcode, zone[0])],
                          500 + radius * math.cos(a), 500 + radius * math.sin(a)))
        n_ride = 0
        for zcode, theme, name, tcode, x, z in rides:
            n_ride += 1
            code = "EQ-KRAKEN" if name == "Le Kraken" and pcode == "PARC-01" else f"EQ-{pnum}-{n_ride:03d}"
            makers = TYPE_BY_CODE[tcode][5]
            lo, hi = TYPE_BY_CODE[tcode][6]
            assets.append({"tchinnin_code": code, "tchinnin_name": name,
                           "tchinnin_parkid": ref("Park", pcode), "tchinnin_themedzoneid": ref("ThemedZone", zcode),
                           "tchinnin_assettypeid": ref("AssetType", tcode),
                           "tchinnin_manufacturerid": ref("Manufacturer", "FAB-01" if code == "EQ-KRAKEN" else rnd.choice(makers)),
                           "_x": x, "_z": z, "tchinnin_dailycycles": rnd.randint(lo, hi)})
        for zcode, theme, tcode, n, x, z in infra:
            if tcode == "TYP-16" and n == 1:
                cardinal = ["Est", "Sud-Est", "Sud", "Sud-Ouest", "Ouest", "Nord-Ouest", "Nord", "Nord-Est"]
                ang = math.degrees(math.atan2(z - 500, x - 500)) % 360
                name = f"Poste HTA {cardinal[int(((ang + 22.5) % 360) // 45)]} — {theme}"
            else:
                name = f"{INFRA_LABEL[tcode]} {theme} {n}"
            n_ride += 1
            assets.append({"tchinnin_code": f"EQ-{pnum}-{n_ride:03d}", "tchinnin_name": name,
                           "tchinnin_parkid": ref("Park", pcode), "tchinnin_themedzoneid": ref("ThemedZone", zcode),
                           "tchinnin_assettypeid": ref("AssetType", tcode),
                           "tchinnin_manufacturerid": ref("Manufacturer", TYPE_BY_CODE[tcode][5][0]),
                           "_x": x, "_z": z, "tchinnin_dailycycles": None})
    # positions are replaced by the site layout (apply_site_layouts) — clearance per footprint is guaranteed there
    # status: ~88 % open, ~9 % closed for maintenance, ~3 % down (Le Kraken open)
    others = [a for a in assets if a["tchinnin_code"] != "EQ-KRAKEN"]
    rnd.shuffle(others)
    n = len(assets)
    n_down, n_maint = round(n * 0.03), round(n * 0.09)
    status = {a["tchinnin_code"]: ST_DOWN for a in others[:n_down]}
    status.update({a["tchinnin_code"]: ST_MAINT for a in others[n_down:n_down + n_maint]})
    rows = []
    for a in assets:
        x, z = a.pop("_x"), a.pop("_z")
        cycles = a.pop("tchinnin_dailycycles")
        a.update({"tchinnin_statuscode": status.get(a["tchinnin_code"], ST_OPEN),
                  "tchinnin_commissioningdate": date(rnd.randint(1996, 2024), rnd.randint(1, 12), rnd.randint(1, 28)),
                  "tchinnin_positionx": round(x, 2), "tchinnin_positionz": round(z, 2),
                  "tchinnin_rotationdegrees": float(rnd.randrange(0, 360, 15)),
                  "tchinnin_dailycycles": cycles,
                  "tchinnin_maxwearpercent": 0.0, "tchinnin_criticalpartcount": 0})
        rows.append(a)
    apply_site_layouts(parks, zones, rows)
    write_table("Park", "tchinnin_code", parks, "Parks of the Vertigo group (12)")
    write_table("ThemedZone", "tchinnin_code", zones, "Themed zones — 6 per park (72)")
    write_table("Asset", "tchinnin_code", rows, f"Assets — 33 rides + 67 infrastructure per park ({len(rows)})")

    # Technicians: 11 per park (hero included in PARC-01) + 18 roaming group technicians
    techs, used = [], set()

    def person(country: str) -> tuple[str, str]:
        first, last = NAMES[country]
        while True:
            f, l = rnd.choice(first), rnd.choice(last)
            if (f, l) not in used and (f, l) != ("Julien", "Morvan"):
                used.add((f, l))
                return f, l

    def tech_row(number, f, l, pcode, country, level, status=TS_ACTIVE, absence=None):
        mult = {LVL_JUNIOR: 1.0, LVL_CONF: 1.2, LVL_EXPERT: 1.45}[level]
        row = {"tchinnin_employeenumber": number, "tchinnin_name": f"{f} {l}",
               "tchinnin_parkid": ref("Park", pcode),
               "tchinnin_email": f"{slug(f)}.{slug(l)}@vertigo-parks.example",
               "tchinnin_levelcode": level,
               "tchinnin_hourlyrate": round(HOURLY_BASE[country] * mult + rnd.uniform(-2, 2), 2),
               "tchinnin_statuscode": status,
               "tchinnin_absencestartdate": absence[0] if absence else None,
               "tchinnin_absenceenddate": absence[1] if absence else None,
               "tchinnin_absencereasoncode": absence[2] if absence else None}
        return row

    used.add(("Julien", "Morvan"))
    techs.append(tech_row("TECH-HERO", "Julien", "Morvan", "PARC-01", "France", LVL_EXPERT, TS_ABSENT,
                          (TODAY - timedelta(days=5), TODAY + timedelta(days=45), ABS_SICK)))
    seq = 0
    for park in PARKS:
        pcode, country = park[0], park[3]
        for _ in range(10 if pcode == "PARC-01" else 11):
            seq += 1
            level = rnd.choices([LVL_JUNIOR, LVL_CONF, LVL_EXPERT], [3, 5, 2])[0]
            f, l = person(country)
            absence = None
            if rnd.random() < 0.05:
                start = TODAY + timedelta(days=rnd.randint(-10, 20))
                absence = (start, start + timedelta(days=rnd.randint(3, 15)), rnd.choice([ABS_LEAVE, ABS_TRAINING]))
            techs.append(tech_row(f"TECH-{seq:04d}", f, l, pcode, country, level,
                                  TS_ABSENT if absence and absence[0] <= TODAY else TS_ACTIVE, absence))
    for g in range(1, 19):  # roaming group technicians, attached to a home park
        park = PARKS[(g - 1) % len(PARKS)]
        f, l = person(park[3])
        techs.append(tech_row(f"TECH-G{g:02d}", f, l, park[0], park[3],
                              rnd.choices([LVL_CONF, LVL_EXPERT], [1, 2])[0]))
    write_table("Technician", "tchinnin_employeenumber", techs,
                f"Technicians — 11 per park + 18 roaming group technicians ({len(techs)})")


if __name__ == "__main__":
    main()
