
const path = require('path');
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');

dotenv.config();

const conectarBanco = require('./Configuracao/banco');

const aplicativo = express();

aplicativo.use(cors());
aplicativo.use(express.json());
aplicativo.use(express.static(path.join(__dirname, '..', 'Front')));

aplicativo.use('/api/auth', require('./Rotas/autenticacao'));
aplicativo.use('/api/laboratorios', require('./Rotas/laboratorios'));
aplicativo.use('/api/orders', require('./Rotas/pedidos'));
aplicativo.use('/api/messages', require('./Rotas/mensagens'));

if (require.main === module) {
    if (!process.env.JWT_SECRET) {
        console.error('Falta JWT_SECRET no arquivo .env (veja .env.example).');
        process.exit(1);
    }

    conectarBanco();

    const porta = process.env.PORT || 5000;
    aplicativo.listen(porta, () => {
        console.log(`🚀 Servidor rodando na porta ${porta}`);
    });
}

module.exports = aplicativo;

