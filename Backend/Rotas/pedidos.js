const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Pedido = require('../Modelos/pedido');
const Impressora = require('../Modelos/impressora');
const { exigirLogin, exigirPerfil } = require('../Intermediarios/autenticacao');

const rotas = express.Router();
rotas.use(exigirLogin);

const diretorioUploads = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(diretorioUploads, { recursive: true });
const upload = multer({
  dest: diretorioUploads,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (requisicao, arquivo, callback) => {
    if (!arquivo.originalname.toLowerCase().endsWith('.stl')) {
      return callback(new Error('Envie um arquivo com extensão .stl.'));
    }
    callback(null, true);
  }
});

const receberArquivoStl = (requisicao, resposta, proximo) => {
  upload.single('arquivoStl')(requisicao, resposta, (erro) => {
    if (!erro) return proximo();
    resposta.status(400).json({ erro: erro.message || 'Não foi possível enviar o arquivo STL.' });
  });
};

const filtroPedidos = (requisicao) => requisicao.sessao.perfil === 'fornecedor'
  ? { $or: [{ fornecedorId: requisicao.sessao.id }, { fornecedorId: null }] }
  : { clienteId: requisicao.sessao.id };

rotas.get('/', async (requisicao, resposta) => {
  const pedidos = await Pedido.find(filtroPedidos(requisicao))
    .populate('fornecedorId', 'nomeInstituicao')
    .populate('clienteId', 'nomeInstituicao')
    .populate('impressoraId', 'marca modelo')
    .sort({ createdAt: -1 });
  resposta.json({ sucesso: true, pedidos });
});

rotas.get('/:id', async (requisicao, resposta) => {
  try {
    const pedido = await Pedido.findOne({ _id: requisicao.params.id, ...filtroPedidos(requisicao) })
      .populate('fornecedorId', 'nomeInstituicao')
      .populate('clienteId', 'nomeInstituicao')
      .populate('impressoraId', 'marca modelo');
    if (!pedido) return resposta.status(404).json({ erro: 'Pedido não encontrado.' });
    resposta.json({ sucesso: true, pedido });
  } catch {
    resposta.status(404).json({ erro: 'Pedido não encontrado.' });
  }
});

rotas.get('/:id/stl', async (requisicao, resposta) => {
  try {
    const pedido = await Pedido.findOne({ _id: requisicao.params.id, ...filtroPedidos(requisicao) });
    if (!pedido || !pedido.arquivoStl || !pedido.arquivoStl.caminho) {
      return resposta.status(404).json({ erro: 'Arquivo STL não encontrado.' });
    }
    const caminho = path.resolve(pedido.arquivoStl.caminho);
    if (!caminho.startsWith(path.resolve(diretorioUploads)) || !fs.existsSync(caminho)) {
      return resposta.status(404).json({ erro: 'Arquivo STL não encontrado.' });
    }
    resposta.download(caminho, pedido.arquivoStl.nome);
  } catch {
    resposta.status(404).json({ erro: 'Arquivo STL não encontrado.' });
  }
});

rotas.patch('/:id/status', exigirPerfil('fornecedor'), async (requisicao, resposta) => {
  try {
    const pedido = await Pedido.findOne({ _id: requisicao.params.id, ...filtroPedidos(requisicao) });
    if (!pedido || !Pedido.schema.path('status').enumValues.includes(requisicao.body.status)) {
      return resposta.status(400).json({ erro: 'Pedido ou status inválido.' });
    }
    pedido.status = requisicao.body.status;
    pedido.fornecedorId = requisicao.sessao.id;
    await pedido.save();
    resposta.json({ sucesso: true });
  } catch (erro) {
    console.error(erro);
    resposta.status(500).json({ erro: 'Erro ao atualizar o pedido.' });
  }
});

rotas.post('/', exigirPerfil('cliente'), receberArquivoStl, async (requisicao, resposta) => {
  try {
    const { paciente, peca, material, prazo, medidas, urgencia, fornecedorId, impressoraId } = requisicao.body;
    if (!paciente || !peca || !prazo) {
      if (requisicao.file) fs.unlinkSync(requisicao.file.path);
      return resposta.status(400).json({ erro: 'Preencha código do paciente, tipo de peça e prazo.' });
    }
    if (!requisicao.file) {
      return resposta.status(400).json({ erro: 'Envie o arquivo STL do pedido.' });
    }
    if (impressoraId && fornecedorId) {
      const impressora = await Impressora.findOne({ _id: impressoraId, fornecedorId });
      if (!impressora) {
        fs.unlinkSync(requisicao.file.path);
        return resposta.status(400).json({ erro: 'Selecione uma impressora válida deste laboratório.' });
      }
    }

    const total = await Pedido.countDocuments();
    const pedido = await Pedido.create({
      codigo: `CS-${new Date().getFullYear()}-${String(total + 1).padStart(4, '0')}`,
      clienteId: requisicao.sessao.id,
      fornecedorId: fornecedorId || undefined,
      impressoraId: impressoraId || undefined,
      paciente, peca, prazo, urgencia,
      material: material || undefined,
      observacoesTecnicas: medidas,
      arquivoStl: {
        nome: requisicao.file.originalname,
        caminho: requisicao.file.path,
        tamanho: requisicao.file.size,
        tipo: requisicao.file.mimetype
      }
    });
    resposta.status(201).json({ sucesso: true, pedido });
  } catch (erro) {
    if (erro.name === 'ValidationError') return resposta.status(400).json({ erro: 'Dados inválidos.' });
    console.error(erro);
    resposta.status(500).json({ erro: 'Erro interno ao registrar o pedido.' });
  }
});

module.exports = rotas;
