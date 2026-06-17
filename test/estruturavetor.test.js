/* eslint-env node, jest */

import PortugolRuntime from "../src/compiler/vm/portugolrun.js";
import { jest, describe, expect, test } from '@jest/globals';

import { doFetchMock } from './jestmocks.js';
doFetchMock();

describe("Estrutura Vetor Test", () => {
    test("deve ler e escrever campos de estrutura em vetor", () => {
        const input = `programa 
{
	const inteiro NUMERO_DE_ALUNOS = 2
	const inteiro NUMERO_DE_NOTAS = 3
	
	estrutura Disciplina
	{
		cadeia nome
		real notas[NUMERO_DE_NOTAS]
	}	
	
	funcao inicio()
	{
		estrutura Disciplina disciplinas[NUMERO_DE_ALUNOS]
		
		para(inteiro i = 0; i < NUMERO_DE_ALUNOS; ++i)
		{
			leia(disciplinas[i].nome)
			
			para(inteiro j = 0; j < NUMERO_DE_NOTAS; ++j)
			{
				leia(disciplinas[i].notas[j])
			}
		}

		para(inteiro i = 0; i < NUMERO_DE_ALUNOS; ++i)
		{
			escreva("Disciplina: ", disciplinas[i].nome, "\\n")
			para(inteiro j = 0; j < NUMERO_DE_NOTAS; ++j)
			{
				escreva("Nota ", j + 1, ": ", disciplinas[i].notas[j], "\\n")
			}
		}
	}
}`;

        let inputs = ["Matematica", "8.5", "9.0", "10.0", "Fisica", "7.0", "8.0", "9.0"];
        let inputIdx = 0;
        
        const mockDiv = {
            value: "",
            leia: () => {
                const val = inputs[inputIdx++];
                return Promise.resolve(val + "\n");
            }
        };

        const run = new PortugolRuntime(mockDiv);
        run.escrever_tempo = false;
        run.iniciarBibliotecas(false, false, false, false, false);
        const compilado = run.compilar(input, false, false);
        expect(compilado.success).toBe(true);

        return run.executar(input, compilado, false).then((saida) => {
            console.log("[TEST COMPLETED] saida:", saida);
            expect(saida).toContain("Disciplina: Matematica");
            expect(saida).toContain("Nota 1: 8.5");
            expect(saida).toContain("Nota 2: 9.0");
            expect(saida).toContain("Nota 3: 10.0");
            expect(saida).toContain("Disciplina: Fisica");
            expect(saida).toContain("Nota 1: 7.0");
            expect(saida).toContain("Nota 2: 8.0");
            expect(saida).toContain("Nota 3: 9.0");
        }).catch((err) => {
            console.log("[TEST ERROR]", err);
            throw err;
        });
    });

    test("deve inicializar vetores e matrizes de estruturas conforme exemplo do usuario", () => {
        const input = `programa
{
	const inteiro NUMERO_DE_ALUNOS = 2
	const inteiro NUMERO_DE_DISCIPLINAS = 2	
	const inteiro NUMERO_DE_NOTAS = 3
	
	funcao inicio ()
	{
		estrutura Disciplina
		{
			cadeia nome
			real notas[NUMERO_DE_NOTAS]
		}
		
		estrutura Aluno
		{
			cadeia nome
			estrutura Disciplina disciplinas[NUMERO_DE_DISCIPLINAS]
		}
		
		estrutura Disciplina disciplinas[NUMERO_DE_DISCIPLINAS] = {{"IPEE",{10.0,7.0,4.0}}, {"Cálculo I",{10.0,10.0,7.0}}}

		estrutura Aluno calouros26_1[NUMERO_DE_ALUNOS] = {{"Fulano",{{"IPEE",{1.0,2.0,3.0}},{"Cálculo I",{7.0,3.0,3.0}}}},{"Beltrano",{{"IPEE",{2.0,4.0,7.0}},{"Cálculo I",{10.0,8.0,1.0}}}}}

		escreva("disciplinas[0].nome: ", disciplinas[0].nome, "\\n")
		escreva("disciplinas[0].notas[0]: ", disciplinas[0].notas[0], "\\n")
		escreva("disciplinas[1].nome: ", disciplinas[1].nome, "\\n")
		escreva("disciplinas[1].notas[2]: ", disciplinas[1].notas[2], "\\n")
		
		escreva("calouros26_1[0].nome: ", calouros26_1[0].nome, "\\n")
		escreva("calouros26_1[0].disciplinas[0].nome: ", calouros26_1[0].disciplinas[0].nome, "\\n")
		escreva("calouros26_1[0].disciplinas[0].notas[1]: ", calouros26_1[0].disciplinas[0].notas[1], "\\n")
		escreva("calouros26_1[1].nome: ", calouros26_1[1].nome, "\\n")
		escreva("calouros26_1[1].disciplinas[1].notas[2]: ", calouros26_1[1].disciplinas[1].notas[2], "\\n")

		estrutura Disciplina grade[2][2] = {
			{ {"IPEE",{10.0,7.0,4.0}}, {"Cálculo I",{10.0,10.0,7.0}} },
			{ {"Física I",{9.0,8.0,7.0}}, {"Álgebra Linear",{8.0,8.0,9.0}} }
		}

		escreva("grade[0][0].nome: ", grade[0][0].nome, "\\n")
		escreva("grade[0][1].notas[2]: ", grade[0][1].notas[2], "\\n")
		escreva("grade[1][0].nome: ", grade[1][0].nome, "\\n")
		escreva("grade[1][1].notas[0]: ", grade[1][1].notas[0], "\\n")
	}
}`;
        const mockDiv = {
            value: "",
            leia: () => {
                return Promise.resolve("\n");
            }
        };

        const run = new PortugolRuntime(mockDiv);
        run.escrever_tempo = false;
        run.iniciarBibliotecas(false, false, false, false, false);
        const compilado = run.compilar(input, false, false);
        expect(compilado.success).toBe(true);

        return run.executar(input, compilado, false).then((saida) => {
            console.log("[TEST COMPLETED] saida:", saida);
            expect(saida).toContain("disciplinas[0].nome: IPEE");
            expect(saida).toContain("disciplinas[0].notas[0]: 10.0");
            expect(saida).toContain("disciplinas[1].nome: Cálculo I");
            expect(saida).toContain("disciplinas[1].notas[2]: 7.0");
            expect(saida).toContain("calouros26_1[0].nome: Fulano");
            expect(saida).toContain("calouros26_1[0].disciplinas[0].nome: IPEE");
            expect(saida).toContain("calouros26_1[0].disciplinas[0].notas[1]: 2.0");
            expect(saida).toContain("calouros26_1[1].nome: Beltrano");
            expect(saida).toContain("calouros26_1[1].disciplinas[1].notas[2]: 1.0");
            expect(saida).toContain("grade[0][0].nome: IPEE");
            expect(saida).toContain("grade[0][1].notas[2]: 7.0");
            expect(saida).toContain("grade[1][0].nome: Física I");
            expect(saida).toContain("grade[1][1].notas[0]: 8.0");
        }).catch((err) => {
            console.log("[TEST ERROR]", err);
            throw err;
        });
    });
});
