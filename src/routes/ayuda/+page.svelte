<script lang="ts">
	import ibReports from '#lib/assets/ib-informes.png';
</script>

<svelte:head>
	<title>Ayuda · Generador del modelo 720</title>
	<meta name="description" content="Cómo descargar los extractos de Interactive Brokers y DEGIRO, y cómo presentar el modelo 720." />
</svelte:head>

<div class="prose-help max-w-2xl">
	<h1 class="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">Ayuda</h1>

	<h2 id="obligacion">Quién tiene que declarar</h2>
	<p>
		El modelo 720 informa de los bienes en el extranjero y se presenta entre el 1 de enero y el 31 de marzo del año
		siguiente. Hay tres grupos independientes: cuentas; valores, fondos y seguros; e inmuebles. Cada grupo se declara si
		en conjunto supera los 50.000 €.
	</p>
	<p>
		Si ya lo presentaste, solo hay que repetirlo cuando el grupo sube más de 20.000 € respecto a la última declaración,
		o cuando dejas de ser titular de algo que declaraste.
	</p>
	<p>Esta herramienta solo genera valores y fondos. El efectivo del broker se declara aparte, en el grupo de cuentas.</p>

	<h2 id="ib">Extracto de Interactive Brokers</h2>
	<ol>
		<li>Entra en Informes y, en la pestaña Extractos, ejecuta la consulta <strong>Actividad</strong>.</li>
		<li>Elige periodo <strong>Anual</strong>, el año que declaras, formato <strong>CSV</strong> e idioma español o inglés.</li>
		<li>Espera a que se genere. A la derecha de la pantalla puedes ver el progreso.</li>
	</ol>
	<p>
		Si tu cuenta se ha migrado y no aparece la opción Anual, pulsa el identificador de cuenta junto al título Informes y
		cambia a la cuenta antigua.
	</p>
	<img src={ibReports} alt="Pantalla de informes de Interactive Brokers con la consulta de actividad" class="rounded-lg border border-stone-200" />
	<h3>Con fechas de compra</h3>
	<p>
		El 720 pide un registro por cada fecha de adquisición y el extracto de actividad no las trae. Con una consulta Flex
		de <strong>Open Positions</strong> en CSV y nivel de detalle <strong>Lot</strong> se rellenan solas. Incluye estos campos:
		ClientName, CurrencyPrimary, FXRateToBase, AssetClass, SubCategory, Description, ISIN, ReportDate, Quantity,
		PositionValue, OpenDateTime y LevelOfDetail.
	</p>

	<h2 id="degiro">Cartera de DEGIRO</h2>
	<p>
		En Cartera, pulsa Exportar, elige la fecha <strong>31 de diciembre</strong> y formato <strong>CSV</strong>. DEGIRO no indica
		qué productos son fondos, así que revisa la columna Tipo.
	</p>

	<h2 id="otros">Otro broker</h2>
	<p>
		Descarga la plantilla CSV, rellena una línea por valor y cárgala como cualquier extracto. Usa <em>accion</em>,
		<em>fondo</em> o <em>bono</em> en la columna tipo, y en cambio_eur las unidades de divisa por euro.
	</p>

	<h2 id="origen">Origen de cada valor</h2>
	<ul>
		<li><strong>Nuevo:</strong> lo declaras por primera vez o lo compraste este año.</li>
		<li><strong>Ya declarado:</strong> estaba en un 720 anterior.</li>
		<li><strong>Extinguido:</strong> lo declaraste y ya no lo tienes. Indica la fecha y el valor de ese día.</li>
	</ul>

	<h2 id="anterior">Si ya presentaste el 720</h2>
	<p>
		Carga el último fichero .720 en el que declaraste tu cartera. La herramienta lo compara con tus extractos y marca el
		origen de cada valor.
	</p>
	<ul>
		<li>
			<strong>Sube más de 20.000 €:</strong> se compara el valor conjunto de valores y fondos con el de esa declaración.
			Si lo supera, y el total pasa de 50.000 €, hay que declararlo todo. Si tienes seguros en el extranjero, súmalos tú.
		</li>
		<li>
			<strong>No sube tanto:</strong> solo es obligatorio declarar lo extinguido. Puedes generar un fichero solo con esos
			valores.
		</li>
	</ul>
	<p>
		Un valor aparece como extinguido si estaba en el 720 y no está en ningún extracto. Pon la fecha y el valor de ese día,
		que no son los del 720 anterior. Quítalo si ya lo declaraste como extinguido en otro año. Vender solo una parte no lo
		extingue.
	</p>
	<p>
		Si compraste más títulos después de esa declaración, separa la compra desde Editar y ponle su fecha: pasa a ser un
		registro nuevo.
	</p>
	<p>
		La norma es el
		<a class="link" href="https://www.boe.es/buscar/act.php?id=BOE-A-2007-15984#a42ter">artículo 42 ter del Real Decreto 1065/2007</a>.
	</p>

	<h2 id="presentar">Presentar el fichero</h2>
	<ol>
		<li>
			Abre el
			<a class="link" href="https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GI34.shtml">modelo 720 en la sede de la AEAT</a>
			y elige la presentación mediante fichero.
		</li>
		<li>Pulsa Leer fichero, selecciona el .720 y después Validar. Validar no presenta nada.</li>
		<li>Revisa los avisos y, si todo está bien, presenta la declaración.</li>
	</ol>
</div>
