import { checkIsMobile } from "./extras/mobile.js";

import { getCurrentTokenIndex, STATE_ASYNC_RETURN, STATE_ENDED, STATE_PAUSED_AT_BREAKPOINT, STATE_STEP, STATE_WAITINGINPUT, VM_getExecJS, VM_getSaida, VM_setBreakpoints, VM_setExecJS, VM_valueToString 
} from "./compiler/vm/vm.js";
import { httpGetAsync, numberOfLinesUntil, cursorToEnd as _cursorToEnd } from "./extras/extras.js";
import { convertArrayType, convertMatrixType, htmlEntities } from "./compiler/tokenizer.js";
import { myClearTimeout } from "./extras/timeout.js";
import { persistentGetValue, persistentStoreValue } from "./extras/persistent.js";
import PortugolRuntime from "./compiler/vm/portugolrun.js";
import EditorManager from "./pages/index/editor.js";
import Hotbar from "./pages/index/hotbar.js";

	const div_saida = document.getElementById("textAreaSaida");
	const errosSaida =document.getElementById("errorArea");
	const div_tabelavariaveis = document.getElementById("divariaveis");

	const myCanvasModal = document.getElementById("myCanvasModal");
	const myCanvasWindow = document.getElementById("myCanvasWindow");
	const myCanvasWindowTitle = document.getElementById("myCanvasWindowTitle");
	const myCanvas = document.getElementById("myCanvas");
	const myCanvasKeys = document.getElementById("myCanvasKeys");
	const hotbar = document.getElementById("hotbar");
	const settingsMenu = document.getElementById("settingsMenu");

	let fontSize = 10;
	
	let isMobile = checkIsMobile();
	if(isMobile) { fontSize = 9; }

	let mostrar_bytecode = false;

	export const portugolRun = new PortugolRuntime(div_saida);

	export const editorManager = new EditorManager();
	const hotbarManager = new Hotbar(hotbar,div_saida,errosSaida,div_tabelavariaveis,isMobile,(sz) => {
		editorManager.resizeEditor(sz);
	});

	const breakpoints = new Set();
	let breakpointMarkers = [];
	
	//####################################################
	//################# UI ###############################
	//####################################################
	function getDisplayType(field)
	{
		if(!field) return undefined;
		if(field.isArray)
		{
			if(field.arrayDim == 1) return convertArrayType(field.type);
			if(field.arrayDim == 2) return convertMatrixType(field.type);
		}
		return field.type;
	}

	function buildStructPrimitiveRows(rows, baseName, value, structDef)
	{
		if(!structDef || !value || typeof value !== "object") return;

		for(const field of structDef)
		{
			const fieldPath = baseName + "." + field.name;
			const fieldValue = value[field.name];
			const isStructField = !!field.structType || (field.type && typeof field.type === "object" && field.type.txt);

			if(isStructField)
			{
				if(field.isArray)
				{
					const walkStructArray = (arr, dim, idxPath) => {
						if(dim <= 0)
						{
							buildStructPrimitiveRows(rows, fieldPath + idxPath, arr, field.structDef);
							return;
						}
						if(!Array.isArray(arr)) return;
						for(let i = 0; i < arr.length; i++)
						{
							walkStructArray(arr[i], dim-1, idxPath + "["+i+"]");
						}
					};

					walkStructArray(fieldValue, field.arrayDim || 1, "");
				}
				else
				{
					buildStructPrimitiveRows(rows, fieldPath, fieldValue, field.structDef);
				}
				continue;
			}

			rows.push({
				name: fieldPath,
				type: getDisplayType(field),
				value: fieldValue
			});
		}
	}

	function toggleBreakpoint(lineNumber) {
		if(breakpoints.has(lineNumber)) {
			breakpoints.delete(lineNumber);
		} else {
			breakpoints.add(lineNumber);
		}
		updateBreakpointMarkers();
	}

	function updateBreakpointMarkers() {
		const session = editorManager.editor.session;
		for(const lineNum of breakpointMarkers) {
			session.removeGutterDecoration(lineNum - 1, 'ace_breakpoint');
		}
		breakpointMarkers = [];

		for(const lineNum of breakpoints) {
			session.addGutterDecoration(lineNum - 1, 'ace_breakpoint');
			breakpointMarkers.push(lineNum);
		}
	}

	function gerarTabelaVariaveis() {
		const tabela = portugolRun.getCurrentDeclaredVariables();

		if(!tabela || tabela.length == 0) {
			ocultarTabelaVariaveis();
			return;
		}

		const wrapper = document.createElement("div");
		wrapper.className = "atecemporcento";

		const table = document.createElement("table");
		table.className = "tabelavariaveis";
		const isDark = document.getElementById("check-tema-escuro-menu")?.checked;
		if(isDark) {
			table.classList.add('dark-theme');
		}
		table.innerHTML = "<thead><tr><th>Variaveis</th></tr></thead>";

		const tbody = document.createElement("tbody");
		for(const v of tabela) {
			const rows = [v];
			if(v.structType && v.structDef)
			{
				if(v.isArray)
				{
					const walkRootStructArray = (arr, dim, idxPath) => {
						if(dim <= 0)
						{
							buildStructPrimitiveRows(rows, v.name + idxPath, arr, v.structDef);
							return;
						}
						if(!Array.isArray(arr)) return;
						for(let i = 0; i < arr.length; i++)
						{
							walkRootStructArray(arr[i], dim-1, idxPath + "["+i+"]");
						}
					};

					walkRootStructArray(v.value, v.arrayDim || 1, "");
				}
				else
				{
					buildStructPrimitiveRows(rows, v.name, v.value, v.structDef);
				}
			}

			for(const row of rows)
			{
				let vtxt = "";

				if (row.value !== undefined && row.value !== null) 
				{
					vtxt = VM_valueToString(row.type, row.value);
				}

				if(vtxt.length > 1000) {
					vtxt = vtxt.substring(0, 1000) + "...";
				}

				const tr = document.createElement("tr");
				const td = document.createElement("td");
				// Usar textContent evita XSS ao exibir nomes e valores de variáveis
				td.textContent = row.name + ":\u2004" + vtxt;
				tr.appendChild(td);
				tbody.appendChild(tr);
			}
		}

		table.appendChild(tbody);
		wrapper.appendChild(table);

		div_tabelavariaveis.style.display = "block";
		div_tabelavariaveis.replaceChildren(wrapper);
	}

	function ocultarTabelaVariaveis() {
		div_tabelavariaveis.style.display = "none";
	}

	function updateButtonLabels() {
		const runBtn = document.getElementById("btn-run");
		if(!runBtn) return;

		if(portugolRun.lastvmState == STATE_ENDED) {
			runBtn.value = "Executar";
		} else if(portugolRun.lastvmState == STATE_PAUSED_AT_BREAKPOINT || portugolRun.lastvmState == STATE_STEP || (portugolRun.lastvmStep && portugolRun.lastvmState == STATE_WAITINGINPUT)) {
			runBtn.value = "Continuar";
		} else {
			runBtn.value = "Parar";
		}
	}

	function updateStopButton(enabled) {
		const stopBtn = document.getElementById("btn-stop");
		if(stopBtn) {
			stopBtn.disabled = !enabled;
		}
	}

	function highlightBreakpointLine() {
		try {
			realcarLinha(editorManager.getValue(), getCurrentTokenIndex(), true);
			gerarTabelaVariaveis();
			updateButtonLabels();
		} catch(e) {
			console.error("Erro ao realçar linha de breakpoint:", e);
		}
	}

	portugolRun.onBreakpointPause = highlightBreakpointLine;

	export function executar(btn,passoapasso)
	{
		if(portugolRun.lastvmState == STATE_STEP || portugolRun.lastvmState == STATE_PAUSED_AT_BREAKPOINT)
		{
			if(!passoapasso)
			{
				hotbarManager.extendUntil("EXTENDED");
				limparErros();
				portugolRun.lastvmStep = false;
				updateStopButton(true);
				if(portugolRun.promisefn)
				{
					portugolRun.promisefn();
				}
				return;
			}

			// abrir hotbar e animar
			hotbarManager.extendUntil("EXTENDED");

			// Limpa erros anteriores
			limparErros();
			portugolRun.lastvmStep = true;
			
			requestAnimationFrame(() => {
				portugolRun.executar_step();
				
				realcarLinha(editorManager.getValue(),getCurrentTokenIndex(),true);
				gerarTabelaVariaveis();
				updateButtonLabels();
			});
			updateStopButton(true);

			return;
		} else {
			ocultarTabelaVariaveis();
		}

		if(portugolRun.lastvmState == STATE_ENDED)
		{
			if(btn.value != "Executar")
			{
				console.error("Botão em estado inconsistente(Deveria ser Executar):"+btn.value);
				btn.value = "Executar";
			}

			autoSave();
			limparErros();
			
			// abrir hotbar e animar
			hotbarManager.extendUntil("EXTENDED");
			
			let string_cod = editorManager.getValue();
			try{
				portugolRun.mostrar_bytecode = mostrar_bytecode;
				let compilado = portugolRun.compilar(string_cod,enviarErro,VM_getExecJS());
				editorManager.updateAutoComplete(compilado);
				if(!compilado.success) {
					console.log(portugolRun.errosCount+" Erros na compilação:");
					updateStopButton(false);
					return;
				}

				VM_setBreakpoints(breakpoints);
				updateStopButton(true);
				updateButtonLabels();

				portugolRun.executar(string_cod,compilado,enviarErro,passoapasso)
				.then((_output) => {

					if(passoapasso)
					limparErros(["info"]); // Limpa o último realce de linha (por algum motivo não funciona no leia quando é pulado)
					updateStopButton(false);
					updateButtonLabels();
				})
				.catch((err) => {
					console.error(err);

					updateStopButton(false);
					updateButtonLabels();
				});

				if(passoapasso)
				{
					requestAnimationFrame(() => {
						realcarLinha(editorManager.getValue(),getCurrentTokenIndex(),true);
						gerarTabelaVariaveis();
						updateButtonLabels();
					});
				}
			}
			catch(e)
			{
				console.error(e);
			
				enviarErro({
					row: 0,
					column: 0,
					columnFim: 0,
					textprev: "",
					textnext: "",
					text: "Erro ao compilar"+e, // Or the Json reply from the parser 
					type: "error", // also warning, info and security
					myErrorType: "compilador"
				});
				updateStopButton(false);
				updateButtonLabels();
				return;
			}
		}
		else
		{
			if(btn.value != "Parar" && btn.value != "Continuar")
			{
				console.error("Botão em estado inconsistente(Deveria ser 'Parar' ou 'Continuar'):"+btn.value);
			}
			btn.value = "Parando...";

			if(portugolRun.parar())
			{
				updateStopButton(false);
				updateButtonLabels();
			}
		}
	}

	export function pararExecucao() {
		if(portugolRun.lastvmState != STATE_ENDED)
		{
			const parou = portugolRun.parar();
			if(parou)
			{
				updateStopButton(false);
				updateButtonLabels();
			}
		}
	}

	export function exemplo(nome)
	{
		httpGetAsync("exemplos/"+nome+".por",
		function(code)
		{
			editorManager.setValue(code); // moves cursor to the start
			limparErros();
		}
		);
		setMostrarModal(false);
	}

	export function setMostrarModal(checked) {
		if(!checked) {
			document.getElementById('modalExemplos').style.display = 'none';
			closeSettingsMenu();
		} else {
			document.getElementById('modalExemplos').style.display = 'table';
		}
	}

	export function showModalExemplos(event) {
		setMostrarModal(true);
		closeSettingsMenu();
		document.getElementById('modalExemplosContent').style.display = 'flex';
		event.stopPropagation();
	}

	/**
	 * Converte URL do GitHub para URL raw
	 * Suporta: github.com/user/repo/exemplo.por ou github.com/user/repo/blob/main/exemplo.por
	 */
	function githubUrlToRaw(githubUrl) {
		// Decodifica URL caso esteja encoded
		let url = decodeURIComponent(githubUrl);
		
		// Remove protocol se existir
		url = url.replace(/^https?:\/\//, '');
		
		// Remove www. se existir
		url = url.replace(/^www\./, '');
		
		// Verifica se é uma URL do GitHub
		if (!url.startsWith('github.com/')) {
			throw new Error('URL inválida: deve começar com github.com/');
		}
		
		// Remove github.com/
		url = url.substring('github.com/'.length);
		
		// Divide em partes: user/repo/resto
		const parts = url.split('/');
		
		if (parts.length < 3) {
			throw new Error('URL do GitHub inválida: formato esperado github.com/user/repo/arquivo.por');
		}
		
		const user = parts[0];
		const repo = parts[1];
		let filePath;
		let branch = 'main'; // branch padrão
		
		// Verifica se tem /blob/ ou /raw/ no caminho
		if (parts[2] === 'blob' || parts[2] === 'raw') {
			// github.com/user/repo/blob/branch/path/file.por
			branch = parts[3] || 'main';
			filePath = parts.slice(4).join('/');
		} else {
			// github.com/user/repo/file.por (assume main branch)
			filePath = parts.slice(2).join('/');
		}
		
		// Se não encontrou filePath, tenta com master como fallback
		if (!filePath) {
			throw new Error('Caminho do arquivo não encontrado na URL');
		}
		
		// Monta URL raw
		return `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${filePath}`;
	}

	/**
	 * Carrega arquivo .por do GitHub a partir da URL
	 */
	export function loadFromGitHub(githubUrl, tryMaster = false) {
		try {
			let rawUrl = githubUrlToRaw(githubUrl);
			
			// Se estiver tentando com master, substitui main por master
			if (tryMaster) {
				rawUrl = rawUrl.replace('/main/', '/master/');
				console.log('Tentando com branch master:', rawUrl);
			} else {
				console.log('Carregando arquivo do GitHub:', rawUrl);
			}
			
			httpGetAsync(rawUrl,
				function(code) {
					editorManager.setValue(code);
					limparErros();
					// Fecha a modal de exemplos após carregar com sucesso
					document.getElementById('modalExemplos').style.display = 'none';
					console.log('Arquivo carregado com sucesso do GitHub');
				}
			).catch(error => {
				console.error('Erro ao carregar arquivo do GitHub:', error);
				
				// Se falhou com main e ainda não tentou com master, tenta novamente
				if (!tryMaster && rawUrl.includes('/main/')) {
					console.log('Falhou com branch main, tentando com master...');
					loadFromGitHub(githubUrl, true);
				} else {
					alert('Erro ao carregar arquivo do GitHub. Verifique se a URL está correta e o arquivo existe.\n\nURL tentada: ' + rawUrl);
				}
			});
		} catch (error) {
			console.error('Erro ao processar URL do GitHub:', error);
			alert('URL do GitHub inválida. Use o formato: github.com/user/repo/arquivo.por\n\nExemplos:\n- github.com/user/repo/exemplo.por\n- github.com/user/repo/blob/main/exemplo.por');
		}
	}

	/**
	 * Verifica se há parâmetro #code na URL e carrega o arquivo
	 */
	function checkAndLoadFromUrl() {
		// Verifica se há hash na URL
		if (window.location.hash) {
			let hash = window.location.hash.substring(1); // Remove o #
			
			// Decodifica a URL (caso tenha sido encoded)
			hash = decodeURIComponent(hash);
			
			// Verifica se é um parâmetro code=
			if (hash.startsWith('code=')) {
				let githubUrl = hash.substring(5); // Remove 'code='
				
				// Remove possíveis espaços em branco
				githubUrl = githubUrl.trim();
				
				if (githubUrl) {
					console.log('Detectado parâmetro code na URL:', githubUrl);
					// Fecha a modal de exemplos antes de carregar
					document.getElementById('modalExemplos').style.display = 'none';
					loadFromGitHub(githubUrl);
					return true;
				}
			}
		}
		return false;
	}

	export function toggleHotbar(show)
	{
		syncCheckbox("check-mostrar-hotbar-menu", show);
		hotbarManager.toggleHotbar(show);
	}

	export function setModoTurbo(checked)
	{
		VM_setExecJS( (portugolRun.lastvmState == STATE_ENDED) && checked);
		syncCheckbox("check-modo-turbo-menu", VM_getExecJS());
		console.log("Modo: "+(VM_getExecJS() ? 'Modo Turbo' : 'Modo Normal'));		
	}

	export function setAutoCompleterState(checked)
	{
		syncCheckbox("check-auto-completar-menu", checked);
		editorManager.setAutoCompleterState(checked);
	}

	export function setDarkTheme(checked)
	{
		syncCheckbox("check-tema-escuro-menu", checked);
		editorManager.setDarkTheme(checked);
		
		// Toggle dark theme class on output divs
		const saidaElements = document.querySelectorAll('.saida');
		saidaElements.forEach(element => {
			if(checked) {
				element.classList.add('dark-theme');
			} else {
				element.classList.remove('dark-theme');
			}
		});
		
		// Toggle dark theme class on table
		const tabelaElement = document.querySelector('.tabelavariaveis');
		if(tabelaElement) {
			if(checked) {
				tabelaElement.classList.add('dark-theme');
			} else {
				tabelaElement.classList.remove('dark-theme');
			}
		}

		// Persist state in localStorage
		try {
			localStorage.setItem('tema_escuro', checked ? 'true' : 'false');
		} catch (e) {
			console.error("Erro ao salvar tema escuro:", e);
		}
	}

	export function setMostrarGutter(checked)
	{
		syncCheckbox("check-mostrar-gutter-menu", checked);
		editorManager.setGutterState(checked);
	}

	export function toggleSettingsMenu(event)
	{
		if(event)
		{
			event.preventDefault();
			event.stopPropagation();
		}

		if(settingsMenu.style.display == "block")
		{
			setMostrarModal(false);
			closeSettingsMenu();
		}
		else
		{
			setMostrarModal(true);
			document.getElementById('modalExemplosContent').style.display = 'none';
			settingsMenu.style.display = "block";
		}
	}

	export function closeSettingsMenu(event)
	{
		if(event)
		{
			event.stopPropagation();
		}

		settingsMenu.style.display = "none";
	}

	function syncCheckbox(id,checked)
	{
		const element = document.getElementById(id);
		if(element)
		{
			element.checked = checked;
		}
	}

	export function executarStepStart(btn)
	{
		//onmousedown="this.className = 'clicou';executar(document.getElementById('btn-run'),true);this.className = 'segurando';" onmouseup="executarStepPause();this.className = '';"
		
		// Assim vai dar um delay maior no primeiro clique, mas se segurar o botão, executa a 10 linhas por segundo
		btn.className = 'clicou';
		executar(document.getElementById('btn-run'),true);
		btn.className = 'segurando';
	}
	
	// soltou o botao
	export function executarStepPause(btn)
	{
		myClearTimeout("STATE_STEP");
		btn.className = '';
	}

	export function preventFocusSaida(event) {
		event.preventDefault();
		event.stopPropagation();

		div_saida.focus();
	}

	export function preventFocusCanvas(event) {
		event.preventDefault();
		event.stopPropagation();

		myCanvas.focus();
	}
		
	export function preventFocus(event) {
		event.preventDefault();
		event.stopPropagation();
		/*if (event.relatedTarget) {
			// Revert focus back to previous blurring element
			event.relatedTarget.focus();
		} else {
			// No previous focus target, blur instead
			event.currentTarget.blur();
		}*/
		editorManager.focus();
	}

	function fonteTamanho(size) 
	{
		fontSize = size;
		editorManager.setFontSize(fontSize);
		
		div_saida.style.fontSize = fontSize+"pt";
		errosSaida.style.fontSize = fontSize+"pt";
		div_tabelavariaveis.style.fontSize = fontSize+"pt";
	}

	export function fonteAumentar()
	{
		fonteTamanho(fontSize+1);
	}
	
	export function fonteDiminuir()
	{
		fonteTamanho(fontSize-1);
	}

	export function save() {
		let string_cod = editorManager.getValue();
		string_cod = string_cod.replace(/\r\n/g,"\n");
		if(typeof Android !== 'undefined')
		{
			Android.save(string_cod); // eslint-disable-line
		}
		else
		{
			let element = document.createElement('a');
			element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(string_cod));
			element.setAttribute('download', 'programa.por');

			element.style.display = 'none';
			document.body.appendChild(element);

			element.click();

			document.body.removeChild(element);
		}
	}

	export function load() {
	
		if(typeof Android !== 'undefined')
		{
			Android.load(); //eslint-disable-line
			// retorna em android_loaded
		}
		else
		{
	
			let element = document.createElement('input');
			element.setAttribute('type', 'file');

			element.style.display = 'none';
			document.body.appendChild(element);

			element.click();
			
			element.addEventListener('change', function(){
				let file = element.files[0];

				let reader = new FileReader();
				reader.onload = function(_progressEvent)
				{
					editorManager.setValue(this.result); // moves cursor to the start
					
					limparErros();
				};
				reader.readAsText(file);
				document.body.removeChild(element);
			});
		
		}
	}
	
	export function editorCommand(keycode)
	{
		editorManager.editorCommand(keycode);
	}

	export function editorType(c)
	{
		editorManager.editorType(c);
	}

	export function GraficosBtnTypeDown(t)
	{
		portugolRun.libraries["Teclado"].tecladoDown({preventDefault:function(){},key:t},t);
	}
	
	export function GraficosBtnTypeUp(t)
	{
		portugolRun.libraries["Teclado"].tecladoUp({preventDefault:function(){},key:t},t);
	}
		
	export function receiveInput(textarea)
	{
		if(portugolRun.lastvmState == STATE_WAITINGINPUT)
		{
			let saidadiv = textarea.value;
			saidadiv = saidadiv.replace(/\r\n/g,"\n");

			let entrada = saidadiv.substring(VM_getSaida().length,saidadiv.length);
			
			if(entrada.endsWith("\n"))
			{
				portugolRun.notifyReceiveInput();
				if(portugolRun.lastvmStep)
				{
					requestAnimationFrame(() => {
						realcarLinha(editorManager.getValue(),getCurrentTokenIndex(),true);
						gerarTabelaVariaveis();
						updateButtonLabels();
					});
				}
			}
		}
		else if(portugolRun.lastvmState != STATE_ENDED)
		{
			div_saida.value = VM_getSaida();
		}
	}

	export function cursorToEnd(textarea) {
		_cursorToEnd(textarea);
	}

	export function abrirPagina(url) {
		if(typeof Android !== 'undefined')
		{
			Android.openWebsite(url); //eslint-disable-line
		}
		else
		{
			window.open(url, "_blank");
		}
	}

	export function toggleMostrarBytecode(mostrar) {
		mostrar_bytecode = mostrar;
		document.getElementById('hidden').style.display = mostrar ? 'block' : 'none';
	}

	/**
	 * PARA FUNCIONAR COM O ANDROID PRECISA DESSAS FUNÇÕES NO OBJETO WINDOW.
	 * É O JEITO DE INTEGRAR
	 */
	export function android_loaded(code){
		editorManager.setValue(code);
		limparErros();
	}
	
	export function android_async_return(retValue)
	{
		if(portugolRun.lastvmState == STATE_ASYNC_RETURN)
		{
			portugolRun.notifyAsyncReturn(retValue);
		}
	}
	window.android_loaded = android_loaded;
	window.android_async_return = android_async_return;
	
	function limparErros(tipoErros)
	{
		editorManager.removeMarkers();
		errosSaida.innerHTML = "";
		if(tipoErros)
		{
			// apaga os erros e re-envia os que nao é para apagar?
			let annots = editorManager.getAnnotations(tipoErros);
			editorManager.removeAnnotations();
			for(let annot of annots) {
				enviarErro(annot);
			}
		}
		else
		{
			editorManager.removeAnnotations();
		}
	}
	
	function realcarLinha(textInput,index,scrollTo)
	{
		let linha = numberOfLinesUntil(index,textInput);
		let prev_line = textInput.substring(textInput.lastIndexOf('\n', index)+1,index);
		let next_line = textInput.substring(index,textInput.indexOf('\n', index));
		
		// Calcula coluna considerando tabs corretamente
		// O Ace Editor usa useSoftTabs: false, então tabs são tabs de verdade
		let coluna = 0;
		for(let i = 0; i < prev_line.length; i++) {
			if(prev_line[i] === '\t') {
				// Tab = avança até o próximo "tab stop" (normalmente colós 4, 8, 12, ...)
				coluna += 4 - (coluna % 4);
			} else {
				coluna++;
			}
		}
		
		// Para colunaFim, apenas soma o tamanho da próxima linha
		let colunaFim = coluna + next_line.length;
		
		editorManager.highlight(linha,coluna,colunaFim,scrollTo);
	}
	
	function enviarErro(annot)
	{
		if(!annot) return;
		
		if(annot.text)
		errosSaida.innerHTML += htmlEntities(annot.text)+"\n";
		if(annot.textprev && annot.textnext)
		{
			errosSaida.innerHTML += htmlEntities(annot.textprev+annot.textnext)+"\n";
			errosSaida.innerHTML += " ".repeat(annot.textprev.length)+"^\n\n";
		}
	
		editorManager.errMarker(annot);
	}
	
	function check_execErros()
	{
		// Get the checkbox
		let btn = document.getElementById("btn-execErros");

		// If the checkbox is checked, display the output text
		portugolRun.execMesmoComErros = !portugolRun.execMesmoComErros;
		if(!portugolRun.execMesmoComErros)
			btn.value = "Ignorar Erros";
		else
			btn.value = "Parar em Erros";
	}
	
	function autoSave()
	{
		try {
			persistentStoreValue("code",editorManager.getValue());
			let autoComplete = document.getElementById("check-auto-completar-menu").checked;
			persistentStoreValue("autoComplete",autoComplete);
			
			let modoTurbo = document.getElementById("check-modo-turbo-menu").checked;
			persistentStoreValue("modoTurbo",modoTurbo);
			
			let mostrandoHotbar = document.getElementById("check-mostrar-hotbar-menu").checked;
			persistentStoreValue("mostrarHotbar",mostrandoHotbar);

			let mostrandoGutter = document.getElementById("check-mostrar-gutter-menu").checked;
			persistentStoreValue("mostrarGutter",mostrandoGutter);
			
			let tamanhoFonte = fontSize;
			persistentStoreValue("tamanhoFonte",tamanhoFonte);
			
		} catch (e) {
			console.error(e);
		}
	}
	
	function getAutoSave()
	{
		let last_code = persistentGetValue("code");
		//var hideHotbar = (""+persistentGetValue("hideHotbar")) == "true";
		let mostrandoHotbar = persistentGetValue("mostrarHotbar");
		let mostrandoGutter = persistentGetValue("mostrarGutter");
		let autoComplete = persistentGetValue("autoComplete");
		let modoTurbo = persistentGetValue("modoTurbo");
		let tamanhoFonte = persistentGetValue("tamanhoFonte");
		
		if(typeof(autoComplete) == "string")
		{
			autoComplete = ""+autoComplete == "true";
			setAutoCompleterState(autoComplete);
		}
		else
		{
			setAutoCompleterState(true);
		}
		
		if(typeof(modoTurbo) == "string")
		{
			modoTurbo = ""+modoTurbo == "true";
			setModoTurbo(modoTurbo);
		}
		else
		{
			setModoTurbo(false);
		}
		
		if(typeof(mostrandoHotbar) == "string")
		{
			// Lembrando da última escolha do usuário
			mostrandoHotbar = ""+mostrandoHotbar == "true";
			toggleHotbar(mostrandoHotbar);
		} 
		else 
		{
			// Padrão mostrar hotbar no mobile, esconder no pc
			toggleHotbar(false);
		}

		if(typeof(tamanhoFonte) == "string")
		{
			fonteTamanho(parseInt(""+tamanhoFonte));
		}

		if(typeof(mostrandoGutter) == "string")
		{
			mostrandoGutter = ""+mostrandoGutter == "true";
			setMostrarGutter(mostrandoGutter);
		}
		else
		{
			setMostrarGutter(!isMobile);
		}
		
		return last_code;
	}
		
	let _PreCompileLastHash = -1;
	let _PreCompileCompileHash = -1;
	// Para melhorar o auto completar e para não ficar os erros para sempre na tela
	// Talvez vai deixar um pouco mais lento, mas só compila se ficar uns 2 a 5 segundos sem escrever nada
	// Também não compila duas vezes seguidas o mesmo código
	// usa o tamanho do código para saber se algo mudou. Talvez deveria usar os listeners do Acer ao invés disso
	function autoPreCompile()
	{
		// Essa compilação é para melhorar o auto completar
		// Não vai precisar fazer nada se o auto completar estiver desativado
		if(!document.getElementById("check-auto-completar-menu").checked) return;
	
		try {
			// Apenas se não estiver executando
			if(portugolRun.lastvmState == STATE_ENDED)
			{
				let string_cod = editorManager.getValue();
				
				// Vai Detectar se escreveu algo ou nao usando hash mesmo??
				//var codigoHash = stringHashCode(string_cod);
				let codigoHash = string_cod.length;
				// 1. não pre compila se escreveu algo nos últimos 2 segundos
				if(_PreCompileLastHash != codigoHash)
				{
					_PreCompileLastHash = codigoHash;
					//console.log("escreveu, espera... Tempo de execução:"+Math.trunc(performance.now()-lastvmTime)+" milissegundos");
					return;
				}
				
				// 2. não pre compila se não escreveu nada desde a ultima compilacao
				
				if(_PreCompileCompileHash == codigoHash)
				{
					//console.log("não escreveu nada, espera... Tempo de execução:"+Math.trunc(performance.now()-lastvmTime)+" milissegundos");
					return;
				}
				_PreCompileCompileHash = codigoHash;
				
				
				// não apaga os erros de execução
				limparErros(["sintatico","semantico","contexto"]);
				
				
				let compilado = portugolRun.compilar(string_cod,enviarErro,false);
				editorManager.updateAutoComplete(compilado);

				//console.log("Compilou:"+compilado.success+" Tempo de execução:"+Math.trunc(performance.now()-lastvmTime)+" milissegundos");
			}
		} catch (e) {
			console.error(e);
		}
	}
	
	function exitHandler()
	{
		let fullscreenElement = document.fullscreenElement || document.mozFullScreenElement || document.webkitFullscreenElement;
		if(!fullscreenElement)
		{
			if(portugolRun.lastvmState != STATE_ENDED) {
				if(portugolRun.libraries["Graficos"].telaCheia)
				{
					portugolRun.libraries["Graficos"].sair_modo_tela_cheia();
				}
			}
		}
	}

	/**
	 * Finalizado declarações...
	 * Iniciando o editor e a interface
	 * 
	 */
	
	portugolRun.iniciarBibliotecas(myCanvas,myCanvasModal,myCanvasWindow,myCanvasWindowTitle,myCanvasKeys);

	div_saida.style.fontSize = fontSize+"pt";
	errosSaida.style.fontSize = fontSize+"pt";
	div_tabelavariaveis.style.fontSize = fontSize+"pt";

	setInterval(autoSave, 10000);
	setInterval(autoPreCompile, 1000);

	//https://stackoverflow.com/questions/821011/prevent-a-webpage-from-navigating-away-using-javascript
	window.onbeforeunload = function() {
		return "";
	};

	// Listener para mudanças no hash da URL
	window.addEventListener('hashchange', function() {
		checkAndLoadFromUrl();
	}, false);

	if (document.addEventListener)
	{
		//window.addEventListener("resize", hideHotBarWhenLandscape);
		document.addEventListener('click', (e) => {
			setMostrarModal(false);
		}, false);
		document.addEventListener('fullscreenchange', exitHandler, false);
		document.addEventListener('mozfullscreenchange', exitHandler, false);
		document.addEventListener('MSFullscreenChange', exitHandler, false);
		document.addEventListener('webkitfullscreenchange', exitHandler, false);
	}

	async function initEditor() {
		await editorManager.initEditor("myEditor",fontSize,portugolRun.libraries,isMobile,() => {
			if(isMobile)
			{
				hotbarManager.collapseUntil("MIDDLE");
			}
			else
			{
				hotbarManager.collapseUntil("EXTENDED");
			}
		});

		// Apply dark theme if persisted in localStorage
		try {
			const persistedTheme = localStorage.getItem('tema_escuro');
			const isDark = persistedTheme === 'true';
			const isDarkFinal = persistedTheme !== null ? isDark : true;
			setDarkTheme(isDarkFinal);
		} catch (e) {
			console.error("Erro ao carregar tema escuro:", e);
		}

		editorManager.editor.on('guttermousedown', (e) => {
			let row = e.row;
			if (row === undefined || row === null || isNaN(row)) {
				const target = e.domEvent?.target || e.target;
				if (target) {
					const gutterRow = target.closest('.ace_gutter-cell');
					if (gutterRow) {
						const rowText = gutterRow.textContent || gutterRow.innerText;
						row = parseInt(rowText) - 1;
					}
				}
			}

			const target = e.domEvent?.target || e.target;
			const isGutterClick = target && (
				target.classList?.contains('ace_gutter-cell') ||
				target.closest('.ace_gutter-cell') !== null
			);

			if(isGutterClick && row >= 0 && !isNaN(row)) {
				toggleBreakpoint(row + 1);
				updateBreakpointMarkers();
				e.preventDefault();
			}
		});

		if (!checkAndLoadFromUrl()) {
			if(isMobile) {
				if(typeof Android === 'undefined')
				{
					editorManager.setValue("programa\n{\n\tfuncao inicio()\n\t{\n\t\t\n\t\tescreva(\"Baixe o aplicativo na play store:\\n\")\n\t\tescreva(\"https://play.google.com/store/apps/details?id=br.erickweil.portugolweb \\n\")\n\t\t\n\t}\n}\n");
				}
			}

			let last_code = getAutoSave();
			if(last_code)
				editorManager.setValue(last_code);
		}

		hotbarManager.resizeEditorToFitHotbar();
		if(isMobile)
		{
			document.body.classList.add('mobile');
		}
	}

	setTimeout(() => {
		initEditor().catch((err) => {
			console.error(err);
		});
	}, 1);