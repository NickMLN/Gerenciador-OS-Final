# Controle de OS AUDIOPHONIC

Programa para Windows 10/11 de 64 bits. Roda em janela própria (não usa navegador), com banco SQLite e backup automático.

## 1) Gerar o instalador (.exe) pelo GitHub
1. No GitHub, abra o repositório e envie **todo o conteúdo desta pasta** para a raiz dele (são 11 arquivos soltos, sem subpastas, além da pasta `.github`). Se o repositório já tiver um `index.html` antigo, pode apagá-lo.
2. Aba **Actions** → **Gerar instalador Windows** → **Run workflow**.
3. Espere terminar (alguns minutos), abra a execução e baixe **Instalador-Controle-de-OS** em *Artifacts* (vem num .zip com o .exe dentro).

## 2) Instalar na máquina do cliente
- Execute o `Instalador-Controle-de-OS-1.0.0.exe` (o Windows pede permissão de administrador).
- O instalador não é assinado digitalmente, então o Windows pode mostrar "O Windows protegeu seu computador": clique em **Mais informações** → **Executar assim mesmo**.
- Fica um atalho na área de trabalho e no menu Iniciar.
- **Antes de criar a primeira OS**, se quiser continuar a numeração antiga, edite o `config.json` (item 3).

## 3) Onde ficam os dados (para o suporte)
Pasta: `C:\ProgramData\SistemaOS` (oculta por padrão; digite o caminho no Explorador).

| Item | O que é |
|---|---|
| `Dados\sistema-os.db` | banco de dados com todas as OS, clientes, produtos e configurações |
| `Backups\` | cópia automática do banco: 1 por dia (a última do dia), guarda as 30 mais recentes |
| `config.json` | opções do suporte (abaixo) |
| `sistema-os.log` | registro de erros |

**config.json**
- `"proximaOS": 4819` → número da primeira OS. Só vale enquanto não existir nenhuma OS.
- `"backupExtra": "E:\\Backup-OS"` → segunda pasta de backup (pendrive/HD externo/rede). Opcional; use barras duplas.

**Restaurar um backup:** feche o programa, copie o arquivo desejado de `Backups\` para `Dados\` com o nome `sistema-os.db` (substituindo) e abra o programa.

**Desinstalar** o programa não apaga `C:\ProgramData\SistemaOS`. Reinstalar ou atualizar mantém todas as OS.

## 4) Atualizar o programa
Aumente a versão em `package.json` (`"version"`), gere um novo instalador (item 1) e instale por cima.

## 5) Detalhes
- Os PDFs gerados pelo botão **PDF** são salvos na pasta Downloads do usuário e abrem automaticamente.
- A janela não tem menus nem ferramentas de desenvolvedor, e nada do programa é acessível pela rede.
- Se a janela não abrir, veja `sistema-os.log`.
