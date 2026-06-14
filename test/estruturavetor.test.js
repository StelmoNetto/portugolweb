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
});
