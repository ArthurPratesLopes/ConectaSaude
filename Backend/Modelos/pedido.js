const mongoose = require('mongoose');

const esquemaPedido = new mongoose.Schema({
  codigo: String,
  paciente: String,
  peca: String,
  prazo: Date,
  urgencia: {
    type: String,
    enum: ['Normal', 'Prioritário', 'Urgente'],
    default: 'Normal'
  },
  clienteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  fornecedorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario'
  },
  impressoraId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Impressora'
  },
  arquivoStl: {
    nome: String,
    caminho: String,
    tamanho: Number,
    tipo: String
  },
  material: {
    type: String
  },
  resolucaoCamada: {
    type: String
  },
  observacoesTecnicas: {
    type: String
  },
  status: {
    type: String,
    enum: ['analise', 'aceito', 'producao', 'pronto', 'recusado'],
    default: 'analise'
  },
  validacaoClinica: {
    aprovado: {
      type: Boolean,
      default: false
    },
    responsavel: {
      type: String
    },
    observacoes: {
      type: String
    }
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Pedido', esquemaPedido, 'orders');