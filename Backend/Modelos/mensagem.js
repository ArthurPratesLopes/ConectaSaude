const mongoose = require('mongoose');

const esquemaMensagem = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Pedido',
    required: true
  },
  remetenteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  texto: {
    type: String,
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Mensagem', esquemaMensagem, 'messages');