const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const port = 3000;

app.use(express.urlencoded({ extended: true }));

// ===========================================
// BANCO DE DADOS (criação automática)
// ===========================================
const db = new sqlite3.Database('./database.db');

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS produto (
      id_produto INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      descricao TEXT,
      estoque_atual INTEGER NOT NULL,
      estoque_minimo INTEGER NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS movimentacao (
      id_movimentacao INTEGER PRIMARY KEY AUTOINCREMENT,
      id_produto INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      quantidade INTEGER NOT NULL,
      data TEXT NOT NULL
    )
  `);

  db.get("SELECT COUNT(*) AS total FROM produto", (err, row) => {
    if (row.total === 0) {
      db.run(`
        INSERT INTO produto (nome, descricao, estoque_atual, estoque_minimo)
        VALUES ('Martelo', 'Martelo simples', 10, 2),
               ('Chave de Fenda', 'Ponta imantada', 5, 1)
      `);
      console.log("Produtos iniciais criados.");
    }
  });
});

// ===========================================
// LOGIN SIMPLES
// ===========================================
app.get('/login', (req, res) => {
  res.send(`
    <h1>Login</h1>
    <form method="POST">
      Usuário: <input name="user"><br><br>
      Senha: <input name="pass" type="password"><br><br>
      <button>Entrar</button>
    </form>
  `);
});

app.post('/login', (req, res) => {
  const { user, pass } = req.body;

  if (user === "admin" && pass === "123") {
    return res.redirect('/home?nome=Administrador');
  }

  res.send(`<p>Login inválido!</p><a href="/login">Tentar novamente</a>`);
});

// ===========================================
// INTERFACE PRINCIPAL
// ===========================================
app.get('/home', (req, res) => {
  const nome = req.query.nome || "Usuário";

  res.send(`
    <h1>Bem-vindo, ${nome}</h1>
    <ul>
      <li><a href="/produtos">Cadastro de Produtos</a></li>
      <li><a href="/estoque">Gestão de Estoque</a></li>
      <li><a href="/login">Logout</a></li>
    </ul>
  `);
});

// ===========================================
// CADASTRO DE PRODUTO (lista, busca e CRUD)
// ===========================================
app.get('/produtos', (req, res) => {
  const busca = req.query.busca || "";

  const sql = busca
    ? "SELECT * FROM produto WHERE nome LIKE ?"
    : "SELECT * FROM produto";

  const params = busca ? [`%${busca}%`] : [];

  db.all(sql, params, (err, produtos) => {
    let linhas = produtos.map(p => `
      <tr>
        <td>${p.id_produto}</td>
        <td>${p.nome}</td>
        <td>${p.estoque_atual}</td>
        <td>
          <a href="/produtos/editar/${p.id_produto}">Editar</a> |
          <a href="/produtos/excluir/${p.id_produto}">Excluir</a>
        </td>
      </tr>
    `).join("");

    res.send(`
      <h1>Cadastro de Produtos</h1>
      <a href="/home">Voltar</a><br><br>

      <form>
        <input name="busca" placeholder="Buscar" value="${busca}">
        <button>Ok</button>
      </form>

      <table border="1" cellpadding="5">
        <tr>
          <th>ID</th><th>Nome</th><th>Estoque</th><th>Ações</th>
        </tr>
        ${linhas}
      </table>

      <h2>Novo Produto</h2>
      <form method="POST" action="/produtos/novo">
        Nome: <input name="nome"><br><br>
        Descrição: <input name="descricao"><br><br>
        Estoque Atual: <input name="estoque_atual" type="number"><br><br>
        Estoque Mínimo: <input name="estoque_minimo" type="number"><br><br>
        <button>Salvar</button>
      </form>
    `);
  });
});

// Criar novo produto
app.post('/produtos/novo', (req, res) => {
  const { nome, descricao, estoque_atual, estoque_minimo } = req.body;

  if (!nome || !estoque_atual) {
    return res.send(`<p>Preencha os campos obrigatórios.</p><a href="/produtos">Voltar</a>`);
  }

  db.run(`
    INSERT INTO produto (nome, descricao, estoque_atual, estoque_minimo)
    VALUES (?, ?, ?, ?)
  `, [nome, descricao, estoque_atual, estoque_minimo], () => {
    res.redirect('/produtos');
  });
});

// Editar
app.get('/produtos/editar/:id', (req, res) => {
  db.get("SELECT * FROM produto WHERE id_produto = ?", [req.params.id], (err, p) => {
    res.send(`
      <h1>Editar Produto</h1>

      <form method="POST">
        Nome: <input name="nome" value="${p.nome}"><br><br>
        Descrição: <input name="descricao" value="${p.descricao}"><br><br>
        Estoque Atual: <input name="estoque_atual" type="number" value="${p.estoque_atual}"><br><br>
        Estoque Mínimo: <input name="estoque_minimo" type="number" value="${p.estoque_minimo}"><br><br>
        <button>Salvar</button>
      </form>

      <a href="/produtos">Voltar</a>
    `);
  });
});

app.post('/produtos/editar/:id', (req, res) => {
  const { nome, descricao, estoque_atual, estoque_minimo } = req.body;

  db.run(`
    UPDATE produto SET nome=?, descricao=?, estoque_atual=?, estoque_minimo=?
    WHERE id_produto=?
  `, [nome, descricao, estoque_atual, estoque_minimo, req.params.id], () => {
    res.redirect('/produtos');
  });
});

// Excluir
app.get('/produtos/excluir/:id', (req, res) => {
  db.run("DELETE FROM produto WHERE id_produto = ?", [req.params.id], () => {
    res.redirect('/produtos');
  });
});

// ===========================================
// GESTÃO DE ESTOQUE (versão enxuta)
// ===========================================
app.get('/estoque', (req, res) => {
  db.all("SELECT * FROM produto ORDER BY nome ASC", [], (err, produtos) => {
    let options = produtos.map(p =>
      `<option value="${p.id_produto}">${p.nome} (Estoque: ${p.estoque_atual})</option>`
    ).join("");

    res.send(`
      <h1>Gestão de Estoque</h1>
      <a href="/home">Voltar</a><br><br>

      <form method="POST">
        Produto:<br>
        <select name="id_produto">${options}</select><br><br>

        Tipo:<br>
        <label><input type="radio" name="tipo" value="entrada" checked> Entrada</label>
        <label><input type="radio" name="tipo" value="saida"> Saída</label><br><br>

        Quantidade:<br>
        <input name="quantidade" type="number"><br><br>

        Data:<br>
        <input name="data" type="date"><br><br>

        <button>Confirmar</button>
      </form>
    `);
  });
});

app.post('/estoque', (req, res) => {
  const { id_produto, tipo, quantidade, data } = req.body;
  const qtd = Number(quantidade);

  db.get("SELECT * FROM produto WHERE id_produto = ?", [id_produto], (err, p) => {
    let novo = tipo === "entrada" ? p.estoque_atual + qtd : p.estoque_atual - qtd;

    if (novo < 0) {
      return res.send(`<p>Saída maior que o estoque.</p><a href="/estoque">Voltar</a>`);
    }

    db.run("UPDATE produto SET estoque_atual=? WHERE id_produto=?", [novo, id_produto]);

    db.run(`
      INSERT INTO movimentacao (id_produto, tipo, quantidade, data)
      VALUES (?, ?, ?, ?)
    `, [id_produto, tipo, qtd, data], () => {

      let alerta = "";
      if (tipo === "saida" && novo < p.estoque_minimo) {
        alerta = `<p  style="color:red;">Estoque abaixo do mínimo!</p>`;
      }

      res.send(`
        <h1>Movimentação Feita</h1>
        ${alerta}
        <a href="/estoque">Voltar</a><br>
        <a href="/home">Home</a>
      `);
    });
  });
});

// ------------------------------------
app.listen(port, () => {
  console.log("Rodando em http://localhost:" + port);
});
