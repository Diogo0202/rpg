import { useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ABILITY_IDS, ABILITY_LABELS } from "../../../../../shared/rules/mork-borg/abilities.ts";
import {
  SHOP_ENTRIES,
  adjustAction,
  advanceAction,
  applyChange,
  attackAction,
  brewAction,
  brokenAction,
  buyAction,
  clearDazeAction,
  consumeAction,
  dawnAction,
  dayAction,
  defenseAction,
  dropArmorAction,
  infectionAction,
  initiativeAction,
  moraleAction,
  payOmen,
  POWER_BLOCKED,
  powerAction,
  reactionAction,
  repairAction,
  restAction,
  scumAction,
  signed,
  standUpAction,
  testAction,
  weaponsOf,
  type Action,
  type FollowUp,
} from "../../../../../shared/rules/mork-borg/actions.ts";
import { abilityOf, dcFor } from "../../../../../shared/rules/mork-borg/checks.ts";
import { specialtyById } from "../../../../../shared/rules/mork-borg/classes.ts";
import { repairArmor } from "../../../../../shared/rules/mork-borg/combat.ts";
import type {
  AbilityId,
  Character,
  CheckKind,
  CheckOptions,
} from "../../../../../shared/rules/mork-borg/contracts.ts";
import { randomDice, specText } from "../../../../../shared/rules/mork-borg/dice.ts";
import { ARMORS } from "../../../../../shared/rules/mork-borg/equipment.ts";
import { canUsePower } from "../../../../../shared/rules/mork-borg/resources.ts";
import { scrollById } from "../../../../../shared/rules/mork-borg/scrolls.ts";
import {
  characterFromValues,
  isMorkBorgSheet,
  readBroken,
  sheetHealth,
} from "../../../../../shared/rules/mork-borg/sheet.ts";
import { morkBorgRoll, type DiceRoll } from "@/lib/dice";
import { NexusContext, type Entity } from "@/lib/nexus/context";
import type { SheetData } from "@/lib/nexus/sheets";
import { Btn, Empty } from "../ui";

type Run = (title: string, action: Action) => void;
type Tab = "test" | "attack" | "defense" | "power" | "time" | "table";
const TABS: Array<[Tab, string]> = [
  ["test", "Teste"],
  ["attack", "Ataque"],
  ["defense", "Defesa"],
  ["power", "Poder"],
  ["time", "Descanso e dias"],
  ["table", "Mesa e loja"],
];
const SELECT = "field-input mt-1 min-h-11 w-full";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      {children}
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <input
        className={SELECT}
        type="number"
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** MÖRK BORG com a ficha: rola no aparelho, aplica as regras e grava a ficha, com ou sem conexão. */
export function MorkBorgPanel({ onRoll }: { onRoll: (roll: DiceRoll | null) => void }) {
  const nexus = useContext(NexusContext);
  const [sheetId, setSheetId] = useState("");
  const sheets = (nexus?.list<SheetData>("character_sheets") ?? []).filter((sheet) =>
    isMorkBorgSheet(sheet.data.system_key, sheet.data.values),
  );
  const sheet = sheets.find((item) => item.id === sheetId) ?? sheets[0];
  if (!nexus || !sheet) return <Empty>Crie uma ficha de MÖRK BORG para rolar com ela.</Empty>;
  return (
    <div className="space-y-4">
      <Field label="Ficha MÖRK BORG">
        <select
          className={SELECT}
          value={sheet.id}
          onChange={(event) => {
            setSheetId(event.target.value);
            onRoll(null);
          }}
        >
          {sheets.map((item) => (
            <option key={item.id} value={item.id}>
              {item.data.name}
            </option>
          ))}
        </select>
      </Field>
      <Board
        key={sheet.id}
        sheet={sheet}
        onRoll={onRoll}
        save={(values) =>
          nexus.update("character_sheets", sheet.id, [{ path: ["values"], value: values }])
        }
      />
    </div>
  );
}

function Board({
  sheet,
  onRoll,
  save,
}: {
  sheet: Entity<SheetData>;
  onRoll: (roll: DiceRoll | null) => void;
  save: (values: SheetData["values"]) => Promise<boolean>;
}) {
  const [tab, setTab] = useState<Tab>("test");
  const [followUps, setFollowUps] = useState<{ from: string; list: FollowUp[] }>({
    from: "",
    list: [],
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const { values } = sheet.data;
  const character = characterFromValues(values);
  const health = sheetHealth(values);
  const dead = health === "morto";
  const broken = readBroken(values.caido);
  const hpBack = broken?.hpBack ?? null;
  // Uma reação parte da ficha de antes da rolagem: qualquer outra gravação a invalida.
  const reactions = followUps.from === JSON.stringify(values) ? followUps.list : [];

  const execute = async (title: string, action: Action) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const dice = randomDice();
      const change = action(dice);
      const next = applyChange(values, change);
      if (next && !(await save(next))) throw new Error("a ficha não foi gravada");
      setFollowUps({ from: JSON.stringify(next ?? values), list: change.after ?? [] });
      // Com dados, quem anuncia o resultado é o palco logo abaixo.
      setMessage(dice.log.length ? "" : `${title}: ${change.message}`);
      onRoll(dice.log.length ? morkBorgRoll(title, change.message, dice.log, change.check) : null);
    } catch (caught) {
      setError(
        `${title} não foi feito: ${caught instanceof Error ? caught.message : String(caught)}.`,
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const run: Run = (title, action) => void execute(title, action);
  const props = { character, run };

  return (
    <div className="space-y-4" aria-busy={busy}>
      <Status character={character} health={health} />
      {dead && (
        <p className="text-sm font-semibold text-destructive" role="alert">
          O personagem morreu. Se foi engano, corrija os PV em Mesa e loja.
        </p>
      )}
      <fieldset disabled={busy} className="space-y-4">
        {health === "caido" && (
          <div className="parchment-inset space-y-2 p-3 text-sm text-ink">
            <p className="font-semibold">Caído: 0 PV</p>
            {broken ? (
              <p>{broken.text}</p>
            ) : (
              <Btn onClick={() => run("Caído", brokenAction)}>Rolar a tabela de Caído (d4)</Btn>
            )}
            {hpBack !== null && (
              <Btn onClick={() => run("Recuperação", () => standUpAction(character, hpBack))}>
                Levantar com {hpBack} PV
              </Btn>
            )}
          </div>
        )}
        <div role="tablist" aria-label="Ações do MÖRK BORG" className="flex flex-wrap gap-2">
          {TABS.map(([id, label]) => (
            <Btn
              key={id}
              size="sm"
              role="tab"
              aria-selected={tab === id}
              variant={tab === id ? "forest" : "outline"}
              onClick={() => setTab(id)}
            >
              {label}
            </Btn>
          ))}
        </div>
        <fieldset disabled={dead && tab !== "table"} className="space-y-3">
          {tab === "test" && <TestForm {...props} />}
          {tab === "attack" && <AttackForm {...props} />}
          {tab === "defense" && <DefenseForm {...props} />}
          {tab === "power" && <PowerForm {...props} />}
          {tab === "time" && <TimeForm {...props} />}
          {tab === "table" && <TableForm {...props} dead={dead} />}
        </fieldset>
      </fieldset>
      {error && (
        <p className="text-sm font-semibold text-destructive" role="alert">
          {error}
        </p>
      )}
      <p className="text-sm font-semibold text-ink" role="status" aria-live="polite">
        {message}
      </p>
      {reactions.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Depois da rolagem">
          {reactions.map(({ label, action }) => (
            <Btn key={label} variant="outline" disabled={busy} onClick={() => run(label, action)}>
              {label}
            </Btn>
          ))}
        </div>
      )}
    </div>
  );
}

function Status({
  character,
  health,
}: {
  character: Character;
  health: "vivo" | "caido" | "morto";
}) {
  const facts: Array<[string, string | number]> = [
    [
      "PV",
      `${character.hp} de ${character.hpMax}${health === "vivo" ? "" : ` (${health === "caido" ? "Caído" : "morto"})`}`,
    ],
    ["Presságios", character.omens],
    ["Poderes", character.powersLeft],
    ["Prata", character.silver],
    ["Armadura", `${ARMORS[character.armorCurrent].name}${character.shield ? " e escudo" : ""}`],
    ["Comida", `${character.foodDays} ${character.foodDays === 1 ? "dia" : "dias"}`],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-ink-muted">{label}</dt>
          <dd className="font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type FormProps = { character: Character; run: Run };

/** CD aberta antes de rolar: base trocável pelo mestre e presságio de −4. */
function useDc(character: Character, kind: CheckKind, itemDc?: number) {
  const [base, setBase] = useState("");
  const [omen, setOmen] = useState(false);
  const spending = omen && character.omens > 0;
  const options: CheckOptions = {
    baseDc: base === "" ? itemDc : Number(base),
    omenLowersDc: spending,
  };
  const dc = dcFor(character, kind, options);
  const ability = abilityOf(kind);
  const view = (
    <>
      <NumberField
        label={`CD base (vazio usa ${itemDc ?? 12})`}
        value={base}
        placeholder={String(itemDc ?? 12)}
        onChange={setBase}
      />
      <Check
        label={`Gastar presságio na CD (restam ${character.omens})`}
        checked={spending}
        disabled={character.omens === 0}
        onChange={setOmen}
      />
      <p className="parchment-inset p-3 text-sm text-ink">
        <b>CD {dc.total}</b>, d20 {signed(character.abilities[ability])} de{" "}
        {ABILITY_LABELS[ability]}.{" "}
        {dc.parts
          .map((part, index) => `${part.label} ${index ? signed(part.value) : part.value}`)
          .join(", ")}
        .
      </p>
    </>
  );
  return { options, view, clear: () => setOmen(false) };
}

function Check({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
      <input
        type="checkbox"
        className="size-5"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

const submit = (action: () => void) => (event: FormEvent) => {
  event.preventDefault();
  action();
};

function TestForm({ character, run }: FormProps) {
  const [kind, setKind] = useState<AbilityId>("agilidade");
  const dc = useDc(character, kind);
  return (
    <form
      className="space-y-3"
      onSubmit={submit(() => {
        run(`Teste de ${ABILITY_LABELS[kind]}`, (dice) =>
          testAction(dice, payOmen(character, dc.options), kind, dc.options),
        );
        dc.clear();
      })}
    >
      <Field label="Habilidade">
        <select
          className={SELECT}
          value={kind}
          onChange={(event) => setKind(event.target.value as AbilityId)}
        >
          {ABILITY_IDS.map((id) => (
            <option key={id} value={id}>
              {ABILITY_LABELS[id]} {signed(character.abilities[id])}
            </option>
          ))}
        </select>
      </Field>
      {dc.view}
      <Btn type="submit">Rolar teste</Btn>
    </form>
  );
}

function AttackForm({ character, run }: FormProps) {
  const weapons = weaponsOf(character);
  const [key, setKey] = useState("");
  const chosen = weapons.find((entry) => entry.key === key) ?? weapons[0]!;
  const dc = useDc(character, chosen.weapon.attack, chosen.weapon.fixedDc?.attack);
  const index = Number(chosen.key);
  const ammo = Number.isInteger(index) ? character.items[index]?.uses : undefined;
  return (
    <form
      className="space-y-3"
      onSubmit={submit(() => {
        run(`Ataque com ${chosen.weapon.name}`, (dice) =>
          attackAction(dice, payOmen(character, dc.options), chosen, dc.options),
        );
        dc.clear();
      })}
    >
      <Field label="Arma">
        <select
          className={SELECT}
          value={chosen.key}
          onChange={(event) => setKey(event.target.value)}
        >
          {weapons.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.weapon.name} ({specText(entry.weapon.damage)})
            </option>
          ))}
        </select>
      </Field>
      {dc.view}
      <div className="flex flex-wrap gap-2">
        <Btn type="submit">Atacar</Btn>
        {ammo !== undefined && (
          <Btn
            variant="outline"
            disabled={ammo === 0}
            onClick={() => run("Munição", () => consumeAction(character, index))}
          >
            Gastar 1 munição ({ammo})
          </Btn>
        )}
      </div>
    </form>
  );
}

function DefenseForm({ character, run }: FormProps) {
  const [count, setCount] = useState("1");
  const [sides, setSides] = useState(6);
  const [breakShield, setBreakShield] = useState(false);
  const breaking = breakShield && character.shield;
  const guard = weaponsOf(character).find((entry) => entry.weapon.fixedDc?.defense !== undefined);
  const dc = useDc(character, "defesa", guard?.weapon.fixedDc?.defense);
  const damage = { count: Math.min(10, Math.max(1, Math.trunc(Number(count)) || 1)), sides };
  return (
    <form
      className="space-y-3"
      onSubmit={submit(() => {
        const options = { ...dc.options, breakShield: breaking };
        run(`Defesa contra ${specText(damage)}`, (dice) =>
          defenseAction(dice, payOmen(character, options), damage, options),
        );
        dc.clear();
        setBreakShield(false);
      })}
    >
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Dados de dano" value={count} onChange={setCount} />
        <Field label="Lados">
          <select
            className={SELECT}
            value={sides}
            onChange={(event) => setSides(Number(event.target.value))}
          >
            {[2, 4, 6, 8, 10, 12].map((value) => (
              <option key={value} value={value}>
                d{value}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Check
        label={`Quebrar o escudo para ignorar o ataque${character.shield ? "" : " (sem escudo)"}`}
        checked={breaking}
        disabled={!character.shield}
        onChange={setBreakShield}
      />
      {guard && (
        <p className="text-xs text-ink-muted">
          CD base {guard.weapon.fixedDc?.defense} por causa de {guard.weapon.name}. Sem ela na mão,
          digite 12.
        </p>
      )}
      {dc.view}
      <Btn type="submit">Defender</Btn>
    </form>
  );
}

function PowerForm({ character, run }: FormProps) {
  const weapons = weaponsOf(character);
  const [index, setIndex] = useState(0);
  const [key, setKey] = useState("desarmado");
  const scrollId = character.scrolls[index] ?? character.scrolls[0];
  const wielded = weapons.find((entry) => entry.key === key)?.weapon ?? null;
  const blocked = scrollId === undefined ? "sem-pergaminho" : canUsePower(character, wielded);
  const dc = useDc(character, "poder");
  return (
    <form
      className="space-y-3"
      onSubmit={submit(() => {
        if (scrollId === undefined) return;
        run(`Poder ${scrollById(scrollId)?.name ?? scrollId}`, (dice) =>
          powerAction(dice, payOmen(character, dc.options), scrollId, wielded, dc.options),
        );
        dc.clear();
      })}
    >
      <Field label="Pergaminho">
        <select
          className={SELECT}
          value={character.scrolls[index] === undefined ? 0 : index}
          disabled={character.scrolls.length === 0}
          onChange={(event) => setIndex(Number(event.target.value))}
        >
          {character.scrolls.length === 0 && <option value={0}>Nenhum</option>}
          {character.scrolls.map((id, position) => (
            <option key={position} value={position}>
              {scrollById(id)?.name ?? id}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Arma na mão">
        <select
          className={SELECT}
          value={wielded ? key : "desarmado"}
          onChange={(event) => setKey(event.target.value)}
        >
          {weapons.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.weapon.name}
            </option>
          ))}
        </select>
      </Field>
      {dc.view}
      {blocked && (
        <p className="text-sm font-semibold text-destructive">
          Impedido: {POWER_BLOCKED[blocked]}.
        </p>
      )}
      {character.dazed && (
        <p className="text-sm font-semibold text-destructive">
          Zonzo: todo Poder falha por uma hora.
        </p>
      )}
      <Btn type="submit" disabled={blocked !== null}>
        Usar Poder
      </Btn>
    </form>
  );
}

function TimeForm({ character, run }: FormProps) {
  const [hours, setHours] = useState("");
  const slept = hours === "" ? undefined : Number(hours);
  const repair = repairArmor(character);
  return (
    <>
      <NumberField
        label="Horas da noite (vazio usa 8; presságios pedem 6)"
        value={hours}
        onChange={setHours}
      />
      <div className="flex flex-wrap gap-2">
        <Btn
          variant="outline"
          onClick={() => run("Amanhecer", (dice) => dawnAction(dice, character))}
        >
          Amanhecer (refaz Poderes)
        </Btn>
        <Btn
          variant="outline"
          onClick={() => run("Fôlego", (dice) => restAction(dice, character, "folego", slept))}
        >
          Tomar fôlego
        </Btn>
        <Btn
          variant="outline"
          onClick={() => run("Noite", (dice) => restAction(dice, character, "noite", slept))}
        >
          Dormir uma noite
        </Btn>
        <Btn
          variant="outline"
          onClick={() => run("Dia com comida", (dice) => dayAction(dice, character, true))}
        >
          Dia com comida
        </Btn>
        <Btn
          variant="outline"
          onClick={() => run("Dia sem comida", (dice) => dayAction(dice, character, false))}
        >
          Dia sem comida
        </Btn>
        <Btn
          variant="outline"
          disabled={!character.dazed}
          onClick={() => run("Uma hora", () => clearDazeAction(character))}
        >
          Passar a hora do zonzo
        </Btn>
        {character.classId === "herbalista" && (
          <Btn variant="outline" onClick={() => run("Decocções", brewAction)}>
            Preparar decocções
          </Btn>
        )}
        <Btn
          variant="outline"
          disabled={!repair}
          onClick={() => run("Reparo", () => repairAction(character))}
        >
          Reparar armadura{repair ? ` (${repair.cost})` : ""}
        </Btn>
        <Btn
          variant="outline"
          disabled={character.armorCurrent === 0}
          onClick={() => run("Avaria", () => dropArmorAction(character))}
        >
          Avariar um grau
        </Btn>
      </div>
      <Check
        label="Infeccionado"
        checked={character.infected}
        onChange={(infected) => run("Infecção", () => infectionAction(character, infected))}
      />
      <Btn onClick={() => run("Melhoria", (dice) => advanceAction(dice, character))}>
        Melhorar (liberado pelo mestre)
      </Btn>
      {character.classId === "escoria" && <ScumForm character={character} run={run} />}
    </>
  );
}

function ScumForm({ character, run }: FormProps) {
  const [which, setWhich] = useState("0");
  const first = character.specialties.length < 2;
  return (
    <div className="space-y-2">
      {!first && (
        <Field label="Especialidade da Escória a sortear de novo">
          <select
            className={SELECT}
            value={which}
            onChange={(event) => setWhich(event.target.value)}
          >
            {character.specialties.map((id, index) => (
              <option key={id} value={index}>
                {specialtyById(id)?.name ?? id}
              </option>
            ))}
            <option value="todas">As duas</option>
          </select>
        </Field>
      )}
      <Btn
        variant="outline"
        onClick={() =>
          run("Especialidade da Escória", (dice) => scumAction(dice, character, which))
        }
      >
        {first ? "Sortear a segunda especialidade" : "Sortear de novo"}
      </Btn>
    </div>
  );
}

type Adjustable = Parameters<typeof adjustAction>[1];

function TableForm({ character, run, dead }: FormProps & { dead: boolean }) {
  const [field, setField] = useState<Adjustable>("hp");
  const [amount, setAmount] = useState("1");
  const [item, setItem] = useState(SHOP_ENTRIES[0]!.id);
  const [morale, setMorale] = useState("7");
  const value = Math.abs(Math.trunc(Number(amount)));
  const price = SHOP_ENTRIES.find((entry) => entry.id === item)?.price ?? 0;
  const change = (sign: 1 | -1) =>
    run("Ajuste", () => adjustAction(character, field, sign * value));
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ajustar">
          <select
            className={SELECT}
            value={field}
            onChange={(event) => setField(event.target.value as Adjustable)}
          >
            <option value="hp">PV</option>
            <option value="silver">Prata</option>
            <option value="omens">Presságios</option>
            <option value="foodDays">Dias de comida</option>
          </select>
        </Field>
        <NumberField label="Quantidade" value={amount} onChange={setAmount} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn variant="outline" disabled={!value} onClick={() => change(-1)}>
          Tirar
        </Btn>
        <Btn variant="outline" disabled={!value} onClick={() => change(1)}>
          Somar
        </Btn>
        {character.items.map(
          (entry, index) =>
            entry.uses !== undefined && (
              <Btn
                key={index}
                variant="outline"
                disabled={dead || entry.uses === 0}
                onClick={() => run("Uso", () => consumeAction(character, index))}
              >
                Gastar 1 de {entry.name} ({entry.uses})
              </Btn>
            ),
        )}
      </div>
      <Field label={`Comprar (prata: ${character.silver})`}>
        <select className={SELECT} value={item} onChange={(event) => setItem(event.target.value)}>
          {(["Armas", "Proteção", "Equipamento"] as const).map((group) => (
            <optgroup key={group} label={group}>
              {SHOP_ENTRIES.filter((entry) => entry.group === group).map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.price})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Btn
        disabled={dead || price > character.silver}
        onClick={() => run("Compra", (dice) => buyAction(dice, character, item))}
      >
        Comprar por {price}
      </Btn>
      <div className="flex flex-wrap gap-2">
        <Btn
          variant="outline"
          onClick={() => run("Iniciativa do grupo", (dice) => initiativeAction(dice, null))}
        >
          Iniciativa do grupo
        </Btn>
        <Btn
          variant="outline"
          onClick={() => run("Iniciativa própria", (dice) => initiativeAction(dice, character))}
        >
          Iniciativa própria
        </Btn>
        <Btn variant="outline" onClick={() => run("Reação", reactionAction)}>
          Rolar reação
        </Btn>
      </div>
      <NumberField label="Moral do inimigo (2 a 12)" value={morale} onChange={setMorale} />
      <Btn
        variant="outline"
        onClick={() => run("Moral", (dice) => moraleAction(dice, Number(morale)))}
      >
        Testar moral
      </Btn>
    </>
  );
}
