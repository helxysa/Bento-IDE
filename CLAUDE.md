# Bento IDE

Antes de mudar código, leia `docs/constitution.md` (regras e quem as garante). Antes de mudar UI, leia também `docs/system-design.md`.

- Respostas em português, curtas, sem tabelas.
- `yarn check:all` precisa ficar verde; regra nova que dá para checar vira teste em `tests/fitness`.
- Não abrir janela (Electron/e2e) sem o ok dela.
- Toda entrega termina em commit: com `yarn check:all` e build verdes, commitar sem esperar pedido (Conventional Commits em inglês, sem atribuição ao Claude). Depois do commit: push, CI verde, avançar a `main` (a release sai sozinha) e o teste é feito direto no app instalado, já atualizado.
