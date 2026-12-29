"""Uma ficha válida de cada modelo base, montada pelos mesmos construtores dos testes da API.

Imprime {chave do sistema: valores}. Roda com o diretório backend/ como atual.
O Um Anel fica de fora: o teste usa os casos de frontend/tests/one-ring-parity.mjs.
"""

import json
from pathlib import Path

from tests import test_demon_fallen_creation as demon
from tests import test_hunter_creation as hunter
from tests import test_mm_creation as mm
from tests import test_mork_borg_play as mork
from tests import test_shadowlords_creation as shadowlords
from tests import test_sotdl_creation as sotdl
from tests.test_vampire_creation_flow import SHEETS

page = next(iter(mm.BOOK.values()))

# O modelo base atual do Caçador é a versão 5; os construtores do teste leem o esquema da 4.
schema = json.loads(Path("tests/fixtures/hunter_starter_v5.json").read_text(encoding="utf-8"))
current = hunter.TemplateDraft.model_validate(schema)
hunter.RULES = {rule.id: rule for rule in current.creation_rules}
hunter.LABELS = {field.id: field.label for field in current.fields}
hunter_values = {key: value for key, value in hunter.values_for_mode(0).items() if key in hunter.LABELS}
hunter_values["distincoes"] = []  # 2 Triunfos sem Distinção, uma das duas combinações da v5
print(json.dumps({
    "vampire-v5": SHEETS["v5"]["values"],
    "vampire-v3": SHEETS["v3"]["values"],
    "hunter": hunter_values,
    "shadow-demon-lord": sotdl.values_for("Humano"),
    "demon-the-fallen": demon.valid_values(),
    "shadowlords": shadowlords.values_for(*shadowlords.BASE),
    "mutantes-malfeitores": page,
    "mork-borg": mork.values_for(),
}, ensure_ascii=False, default=str))
