require('dotenv').config();
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const multer = require('multer');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// 🔑 CONFIGURAÇÃO DO SUPABASE
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Erro: SUPABASE_URL e SUPABASE_KEY são obrigatórios nas variáveis de ambiente.');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // ✅ Caminho padronizado

// Configuração do Multer (armazena em memória)
const storage = multer.memoryStorage();
const upload = multer({ storage });

// Rota inicial
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html')); // ✅ Caminho consistente
});

// --- API: Listar Lojas ---
app.get('/api/lojas', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('lojas')
            .select('*')
            .order('data_criacao', { ascending: false });

        if (error) throw error;

        const STATUS_CHOICES = [
            { key: '1_Pendente', title: '🟡 A Verifcar', color: 'bg-secondary' },
            { key: '2_Em_Analise', title: '🟠 Em Análise', color: 'bg-warning' },
            { key: '3_Solicitado', title: '🔴 Solicitação Enviada', color: 'bg-danger' },
            { key: '4_Solucionado', title: '🟢 Solucionado', color: 'bg-success' },
            { key: '5_Encerrado', title: '⚫ Encerrado/Arquivado', color: 'bg-dark' },
        ];

        const lojasComCor = data.map(loja => {
            const statusInfo = STATUS_CHOICES.find(s => s.key === loja.status_controle) || STATUS_CHOICES[0];
            return {
                ...loja,
                status_cor: statusInfo.color,
                status_titulo: statusInfo.title
            };
        });

        const lojasPorStatus = STATUS_CHOICES.map(status => ({
            ...status,
            lojas: lojasComCor.filter(loja => loja.status_controle === status.key)
        }));

        res.json({ lojas: lojasComCor, lojasPorStatus, statusChoices: STATUS_CHOICES });
    } catch (error) {
        console.error('Erro ao buscar lojas:', error);
        res.status(500).json({ error: 'Falha ao carregar dados.' });
    }
});

// --- API: Detalhes de uma Loja ---
app.get('/api/lojas/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    try {
        const { data, error } = await supabase
            .from('lojas')
            .select('*')
            .eq('id', id)
            .single();

        if (error || !data) {
            return res.status(404).json({ error: 'Loja não encontrada.' });
        }

        const STATUS_CHOICES = [
            { key: '1_Pendente', title: '🟡 A Verifcar', color: 'bg-secondary' },
            { key: '2_Em_Analise', title: '🟠 Em Análise', color: 'bg-warning' },
            { key: '3_Solicitado', title: '🔴 Solicitação Enviada', color: 'bg-danger' },
            { key: '4_Solucionado', title: '🟢 Solucionado', color: 'bg-success' },
            { key: '5_Encerrado', title: '⚫ Encerrado/Arquivado', color: 'bg-dark' },
        ];

        const statusInfo = STATUS_CHOICES.find(s => s.key === data.status_controle) || STATUS_CHOICES[0];
        const lojaDetalhe = {
            ...data,
            status_cor: statusInfo.color,
            status_titulo: statusInfo.title
        };

        res.json(lojaDetalhe);
    } catch (error) {
        console.error('Erro ao buscar loja:', error);
        res.status(500).json({ error: 'Falha ao carregar detalhes.' });
    }
});

// --- API: Criar Nova Loja ---
app.post('/api/lojas', async (req, res) => {
    const { nome, provedor, observacao_link, status_link } = req.body;

    if (!nome || !provedor || !status_link) {
        return res.status(400).json({ error: 'Campos obrigatórios faltando.' });
    }

    const novaLoja = {
        nome,
        identificador: nome,
        provedor,
        observacao_link: observacao_link || '',
        status_link: status_link,
        status_controle: '1_Pendente',
        data_criacao: new Date().toISOString(),
        data_ultima_verificacao: new Date().toISOString(),
        observacoes: []
    };

    try {
        const { data, error } = await supabase
            .from('lojas')
            .insert([novaLoja])
            .select()
            .single();

        if (error) throw error;
        res.status(201).json(data);
    } catch (error) {
        console.error('Erro ao criar loja:', error);
        res.status(500).json({ error: 'Falha ao registrar loja.' });
    }
});

// --- API: Atualizar Status de Controle ---
app.put('/api/lojas/:id/status', async (req, res) => {
    const id = parseInt(req.params.id);
    const { novo_status } = req.body;

    const updateFields = {
        status_controle: novo_status,
        data_ultima_verificacao: new Date().toISOString()
    };
    if (novo_status === '4_Solucionado') {
        updateFields.status_link = 'ON';
    }

    try {
        const { data, error } = await supabase
            .from('lojas')
            .update(updateFields)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;
        res.json(data);
    } catch (error) {
        console.error('Erro ao atualizar status:', error);
        res.status(500).json({ error: 'Falha ao atualizar status.' });
    }
});

// --- API: Atualizar APENAS o Status do Link ---
app.put('/api/lojas/:id/status-link', async (req, res) => {
    const id = parseInt(req.params.id);
    const { novo_status_link } = req.body;

    try {
        const { data, error } = await supabase
            .from('lojas')
            .update({
                status_link: novo_status_link,
                data_ultima_verificacao: new Date().toISOString()
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;
        res.json(data);
    } catch (error) {
        console.error('Erro ao atualizar status do link:', error);
        res.status(500).json({ error: 'Falha ao atualizar status do link.' });
    }
});

// --- API: Adicionar Nova Observação (com Foto) ---
app.post('/api/lojas/:id/observacao', upload.single('foto'), async (req, res) => {
    const id = parseInt(req.params.id);
    const { texto } = req.body;
    let fotoUrl = null;

    if (req.file) {
        const fileName = `${Date.now()}-${Math.floor(Math.random() * 1000)}.${req.file.originalname.split('.').pop()}`;
        const { error } = await supabase.storage
            .from('uploads')
            .upload(fileName, req.file.buffer, {
                contentType: req.file.mimetype,
                upsert: true
            });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage.from('uploads').getPublicUrl(fileName);
        fotoUrl = publicUrl;
    }

    try {
        const { data: loja, error: updateError } = await supabase
            .from('lojas')
            .select('observacoes')
            .eq('id', id)
            .single();

        if (updateError) throw updateError;

        const observacoes = loja.observacoes || [];
        observacoes.push({
            id: Date.now(),
            data_hora: new Date().toISOString(),
            texto: texto,
            fotoUrl: fotoUrl
        });

        const { error: updateError2 } = await supabase
            .from('lojas')
            .update({
                observacoes: observacoes,
                data_ultima_verificacao: new Date().toISOString()
            })
            .eq('id', id);

        if (updateError2) throw updateError2;

        res.status(201).json({ id: observacoes[observacoes.length - 1].id, ...observacoes[observacoes.length - 1] });
    } catch (error) {
        console.error('Erro ao adicionar observação:', error);
        res.status(500).json({ error: 'Falha ao adicionar observação.' });
    }
});

// --- API: Excluir Registro Definitivamente ---
app.delete('/api/lojas/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    try {
        const { error } = await supabase
            .from('lojas')
            .delete()
            .eq('id', id);

        if (error) throw error;

        res.status(200).json({ message: 'Registro excluído com sucesso.' });
    } catch (error) {
        console.error('Erro ao excluir loja:', error);
        res.status(500).json({ error: 'Falha ao excluir registro.' });
    }
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`\n✅ Servidor rodando em: http://localhost:${PORT}`);
});
