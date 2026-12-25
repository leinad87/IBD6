import { decodeFile, parseStatement } from '#lib/brokers/index.ts';
import { assemble, type Declarant, type Rates, type Source } from '#lib/modelo720/declaration.ts';
import { is720File, parsePrevious, type PreviousDeclaration } from '#lib/modelo720/previous.ts';

export interface LoadedFile extends Source {
	filename: string;
	text: string;
}

/**
 * Lo que el usuario ha cargado y editado. Vive en memoria mientras la pestaña esté abierta:
 * se conserva al navegar entre páginas y no se guarda en ningún sitio.
 */
class Session {
	declarant = $state<Declarant>({
		year: new Date().getFullYear() - 1,
		nif: '',
		name: '',
		phone: '',
		submission: 'normal',
		previousId: '',
		condition: 1,
		conditionDetail: '',
		participation: 100
	});
	sources = $state<LoadedFile[]>([]);
	rates = $state<Rates>({});
	previous = $state<PreviousDeclaration & { filename: string }>();
	onlyExtinguished = $state(false);
	loadErrors = $state<string[]>([]);

	/** Todos los valores, con su origen y su importe en euros. */
	full = $derived(assemble(this.declarant, this.sources, this.rates, this.previous));

	load = async (files: File[]) => {
		this.loadErrors = [];
		for (const file of files) {
			try {
				const text = decodeFile(await file.arrayBuffer());
				if (is720File(text)) this.#loadPrevious(file.name, text);
				else this.#loadStatement(file.name, text);
			} catch (e) {
				this.loadErrors.push(`${file.name}: ${(e as Error).message}`);
			}
		}
	};

	#loadStatement(filename: string, text: string) {
		if (this.sources.some((s) => s.text === text)) throw new Error('Este extracto ya está cargado.');
		const statement = parseStatement(text);

		for (const [currency, rate] of Object.entries(statement.unitsPerEur)) {
			const current = this.rates[currency];
			if (!current) this.rates[currency] = Number(rate.toPrecision(6));
			else if (Math.abs(current / rate - 1) > 0.01) {
				statement.notices.push(
					`Este extracto usa otro cambio de ${currency} (${rate.toPrecision(5)}). Se mantiene ${current}.`
				);
			}
		}
		if (!this.sources.length && statement.asOf?.endsWith('-12-31')) {
			this.declarant.year = Number(statement.asOf.slice(0, 4));
		}
		if (!this.declarant.name && statement.holder) this.declarant.name = statement.holder;

		this.sources.push({
			id: crypto.randomUUID(),
			filename,
			text,
			statement,
			custodyCountry: statement.custodyCountry ?? ''
		});
	}

	#loadPrevious(filename: string, text: string) {
		const loaded = parsePrevious(text);
		const { declarant } = this;
		this.previous = { ...loaded, filename };
		declarant.nif ||= loaded.nif;
		// El nombre del 720 ya va con los apellidos delante; el del extracto, normalmente no.
		if (!declarant.name || this.sources.some((s) => s.statement.holder === declarant.name)) declarant.name = loaded.name;
		// La versión antigua de esta web ponía siempre 666666666.
		if (!declarant.phone && /^[1-9]\d{8}$/.test(loaded.phone) && loaded.phone !== '666666666') declarant.phone = loaded.phone;
	}

	removeSource(id: string) {
		this.sources = this.sources.filter((s) => s.id !== id);
		const used = new Set(this.sources.flatMap((s) => s.statement.positions.map((p) => p.currency)));
		for (const currency of Object.keys(this.rates)) if (!used.has(currency)) delete this.rates[currency];
	}
}

export const session = new Session();
