class TextEditor {
    constructor() {
        this.editor = document.getElementById('editor');
        this.preview = document.getElementById('preview');
        this.currentDocument = {
            name: 'Documento sem título',
            content: '',
            lastModified: null
        };
        this.recentDocuments = JSON.parse(localStorage.getItem('recentDocuments')) || [];
        this.currentZoom = 100;
        this.currentView = 'edit';
        this.autoSaveInterval = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.updateStats();
        this.updateClock();
        this.renderRecentDocuments();
        this.startAutoSave();
        this.loadTheme();
        
        setInterval(() => this.updateClock(), 1000);
        setInterval(() => this.updateCursorPosition(), 100);
    }

    setupEventListeners() {
        this.editor.addEventListener('input', () => {
            this.updateStats();
            this.updateLastModified();
            this.updatePreview();
            this.markAsUnsaved();
        });

        this.editor.addEventListener('keydown', (e) => {
            this.handleKeyboardShortcuts(e);
        });

        this.editor.addEventListener('paste', (e) => {
            this.handlePaste(e);
        });

        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey) {
                switch (e.key) {
                    case 's':
                        e.preventDefault();
                        this.saveDocument();
                        break;
                    case 'o':
                        e.preventDefault();
                        this.openDocument();
                        break;
                    case 'n':
                        e.preventDefault();
                        this.newDocument();
                        break;
                }
            }
        });
    }

    handleKeyboardShortcuts(e) {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'b':
                    e.preventDefault();
                    this.execCommand('bold');
                    break;
                case 'i':
                    e.preventDefault();
                    this.execCommand('italic');
                    break;
                case 'u':
                    e.preventDefault();
                    this.execCommand('underline');
                    break;
                case 'z':
                    e.preventDefault();
                    if (e.shiftKey) {
                        this.execCommand('redo');
                    } else {
                        this.execCommand('undo');
                    }
                    break;
                case 'f':
                    e.preventDefault();
                    this.findReplace();
                    break;
            }
        }
    }

    handlePaste(e) {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text/plain');
        document.execCommand('insertText', false, text);
    }

    execCommand(command, value = null) {
        document.execCommand(command, false, value);
        this.editor.focus();
        this.updatePreview();
    }

    changeFontFamily(font) {
        this.execCommand('fontName', font);
    }

    changeFontSize(size) {
        this.execCommand('fontSize', '7');
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            if (!range.collapsed) {
                const span = document.createElement('span');
                span.style.fontSize = size + 'px';
                try {
                    range.surroundContents(span);
                } catch (e) {
                    span.appendChild(range.extractContents());
                    range.insertNode(span);
                }
                selection.removeAllRanges();
            }
        }
        this.updatePreview();
    }

    changeTextColor(color) {
        this.execCommand('foreColor', color);
    }

    changeBackgroundColor(color) {
        this.execCommand('backColor', color);
    }

    insertTable() {
        document.getElementById('tableModal').style.display = 'block';
    }

    createTable() {
        const rows = parseInt(document.getElementById('tableRows').value);
        const cols = parseInt(document.getElementById('tableCols').value);
        
        let tableHTML = '<table style="border-collapse: collapse; width: 100%; margin: 1rem 0;">';
        
        for (let i = 0; i < rows; i++) {
            tableHTML += '<tr>';
            for (let j = 0; j < cols; j++) {
                const cellTag = i === 0 ? 'th' : 'td';
                tableHTML += `<${cellTag} style="border: 1px solid #ddd; padding: 8px; text-align: left;">${i === 0 ? `Cabeçalho ${j + 1}` : `Célula ${i},${j + 1}`}</${cellTag}>`;
            }
            tableHTML += '</tr>';
        }
        
        tableHTML += '</table>';
        
        this.execCommand('insertHTML', tableHTML);
        this.closeModal('tableModal');
    }

    insertLink() {
        const url = prompt('Digite a URL do link:');
        if (url) {
            const text = prompt('Digite o texto do link:', url);
            if (text) {
                this.execCommand('insertHTML', `<a href="${url}" target="_blank">${text}</a>`);
            }
        }
    }

    insertImage() {
        document.getElementById('imageInput').click();
    }

    handleImageInsert(event) {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = `<img src="${e.target.result}" style="max-width: 100%; height: auto; margin: 1rem 0;" alt="Imagem inserida">`;
                this.execCommand('insertHTML', img);
            };
            reader.readAsDataURL(file);
        }
    }

    insertDate() {
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        this.execCommand('insertText', dateStr);
    }

    findReplace() {
        document.getElementById('findReplaceModal').style.display = 'block';
    }

    findNext() {
        const findText = document.getElementById('findText').value;
        if (findText) {
            window.find(findText, false, false, true, false, true, false);
        }
    }

    replaceAll() {
        const findText = document.getElementById('findText').value;
        const replaceText = document.getElementById('replaceText').value;
        
        if (findText) {
            const content = this.editor.innerHTML;
            const caseSensitive = document.getElementById('caseSensitive').checked;
            const wholeWord = document.getElementById('wholeWord').checked;
            
            let flags = 'g';
            if (!caseSensitive) flags += 'i';
            
            let pattern = findText;
            if (wholeWord) pattern = `\\b${pattern}\\b`;
            
            const regex = new RegExp(pattern, flags);
            const newContent = content.replace(regex, replaceText);
            
            this.editor.innerHTML = newContent;
            this.updatePreview();
            this.closeModal('findReplaceModal');
            this.showNotification(`Texto substituído com sucesso!`, 'success');
        }
    }

    wordCount() {
        const text = this.editor.innerText || this.editor.textContent;
        const words = text.trim().split(/\s+/).filter(word => word.length > 0).length;
        const chars = text.length;
        const charsNoSpaces = text.replace(/\s/g, '').length;
        
        alert(`Estatísticas do documento:
Palavras: ${words}
Caracteres (com espaços): ${chars}
Caracteres (sem espaços): ${charsNoSpaces}
Parágrafos: ${this.editor.querySelectorAll('p, div').length || 1}`);
    }

    newDocument() {
        if (this.hasUnsavedChanges()) {
            if (!confirm('Há alterações não salvas. Deseja continuar?')) {
                return;
            }
        }
        
        this.currentDocument = {
            name: 'Documento sem título',
            content: '',
            lastModified: null
        };
        
        this.editor.innerHTML = '';
        document.getElementById('documentName').value = this.currentDocument.name;
        this.updateStats();
        this.updatePreview();
        this.markAsSaved();
        this.showNotification('Novo documento criado', 'success');
    }

    openDocument() {
        document.getElementById('fileInput').click();
    }

    handleFileOpen(event) {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                this.currentDocument.name = file.name.replace(/\.[^/.]+$/, "");
                this.currentDocument.content = e.target.result;
                this.currentDocument.lastModified = new Date();
                
                this.editor.innerHTML = e.target.result;
                document.getElementById('documentName').value = this.currentDocument.name;
                
                this.addToRecentDocuments();
                this.updateStats();
                this.updatePreview();
                this.markAsSaved();
                this.showNotification(`Documento "${this.currentDocument.name}" aberto`, 'success');
            };
            reader.readAsText(file);
        }
    }

    saveDocument() {
        this.currentDocument.content = this.editor.innerHTML;
        this.currentDocument.lastModified = new Date();
        
        const blob = new Blob([this.currentDocument.content], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.currentDocument.name}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.addToRecentDocuments();
        this.markAsSaved();
        this.showNotification(`Documento "${this.currentDocument.name}" salvo`, 'success');
    }

    exportDocument() {
        const format = prompt('Escolha o formato de exportação:\n1 - HTML\n2 - Texto simples\n3 - PDF (simulado)', '1');
        
        let content, filename, mimeType;
        
        switch (format) {
            case '1':
                content = this.editor.innerHTML;
                filename = `${this.currentDocument.name}.html`;
                mimeType = 'text/html';
                break;
            case '2':
                content = this.editor.innerText || this.editor.textContent;
                filename = `${this.currentDocument.name}.txt`;
                mimeType = 'text/plain';
                break;
            case '3':
                content = `PDF Export - ${this.currentDocument.name}\n\n${this.editor.innerText || this.editor.textContent}`;
                filename = `${this.currentDocument.name}.pdf.txt`;
                mimeType = 'text/plain';
                break;
            default:
                return;
        }
        
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.showNotification(`Documento exportado como ${filename}`, 'success');
    }

    loadTemplate(templateType) {
        const templates = {
            carta: `
                <div style="margin-bottom: 2rem;">
                    <div style="text-align: right; margin-bottom: 2rem;">
                        [Sua Cidade], [Data]
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <strong>Para:</strong><br>
                        [Nome do Destinatário]<br>
                        [Endereço]<br>
                        [Cidade, Estado, CEP]
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <strong>Assunto:</strong> [Assunto da Carta]
                    </div>
                    
                    <div style="margin-bottom: 1rem;">
                        Prezado(a) [Nome],
                    </div>
                    
                    <div style="margin-bottom: 1rem; text-align: justify;">
                        [Conteúdo da carta...]
                    </div>
                    
                    <div style="margin-top: 2rem;">
                        Atenciosamente,<br><br>
                        [Seu Nome]<br>
                        [Seu Cargo/Título]
                    </div>
                </div>
            `,
            curriculo: `
                <div style="max-width: 800px; margin: 0 auto;">
                    <div style="text-align: center; margin-bottom: 2rem; border-bottom: 2px solid #333; padding-bottom: 1rem;">
                        <h1 style="margin: 0; color: #333;">[SEU NOME]</h1>
                        <p style="margin: 0.5rem 0; color: #666;">[Sua Profissão/Área]</p>
                        <p style="margin: 0; font-size: 0.9rem;">
                            📧 [email@exemplo.com] | 📱 [telefone] | 🌐 [linkedin/site]
                        </p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 1px solid #ccc;">OBJETIVO</h2>
                        <p>[Descreva seu objetivo profissional...]</p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 1px solid #ccc;">EXPERIÊNCIA PROFISSIONAL</h2>
                        <div style="margin-bottom: 1rem;">
                            <h3 style="margin: 0; color: #555;">[Cargo] - [Empresa]</h3>
                            <p style="margin: 0; font-size: 0.9rem; color: #666;">[Período]</p>
                            <ul>
                                <li>[Responsabilidade/conquista 1]</li>
                                <li>[Responsabilidade/conquista 2]</li>
                            </ul>
                        </div>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 1px solid #ccc;">FORMAÇÃO ACADÊMICA</h2>
                        <div>
                            <h3 style="margin: 0; color: #555;">[Curso] - [Instituição]</h3>
                            <p style="margin: 0; font-size: 0.9rem; color: #666;">[Período]</p>
                        </div>
                    </div>
                    
                    <div>
                        <h2 style="color: #333; border-bottom: 1px solid #ccc;">HABILIDADES</h2>
                        <ul>
                            <li>[Habilidade 1]</li>
                            <li>[Habilidade 2]</li>
                            <li>[Habilidade 3]</li>
                        </ul>
                    </div>
                </div>
            `,
            relatorio: `
                <div style="max-width: 800px; margin: 0 auto;">
                    <div style="text-align: center; margin-bottom: 3rem;">
                        <h1 style="color: #333; margin-bottom: 0.5rem;">[TÍTULO DO RELATÓRIO]</h1>
                        <p style="color: #666; margin: 0;">[Subtítulo ou descrição]</p>
                        <p style="color: #666; margin-top: 1rem; font-size: 0.9rem;">
                            Elaborado por: [Seu Nome]<br>
                            Data: [Data atual]
                        </p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 2px solid #333;">1. RESUMO EXECUTIVO</h2>
                        <p>[Breve resumo dos principais pontos do relatório...]</p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 2px solid #333;">2. INTRODUÇÃO</h2>
                        <p>[Contexto e objetivos do relatório...]</p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 2px solid #333;">3. METODOLOGIA</h2>
                        <p>[Descrição dos métodos utilizados...]</p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 2px solid #333;">4. RESULTADOS</h2>
                        <p>[Apresentação dos resultados encontrados...]</p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333; border-bottom: 2px solid #333;">5. CONCLUSÕES</h2>
                        <p>[Conclusões baseadas nos resultados...]</p>
                    </div>
                    
                    <div>
                        <h2 style="color: #333; border-bottom: 2px solid #333;">6. RECOMENDAÇÕES</h2>
                        <ul>
                            <li>[Recomendação 1]</li>
                            <li>[Recomendação 2]</li>
                            <li>[Recomendação 3]</li>
                        </ul>
                    </div>
                </div>
            `,
            artigo: `
                <div style="max-width: 800px; margin: 0 auto;">
                    <div style="text-align: center; margin-bottom: 3rem;">
                        <h1 style="color: #333; margin-bottom: 1rem; line-height: 1.2;">[TÍTULO DO ARTIGO]</h1>
                        <p style="color: #666; margin: 0; font-style: italic;">
                            Por [Seu Nome] | [Data de Publicação]
                        </p>
                    </div>
                    
                    <div style="margin-bottom: 2rem; font-style: italic; background: #f5f5f5; padding: 1rem; border-left: 4px solid #333;">
                        <strong>Resumo:</strong> [Breve resumo do artigo em 2-3 frases...]
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333;">Introdução</h2>
                        <p style="text-align: justify; line-height: 1.6;">
                            [Parágrafo introdutório que apresenta o tema e desperta o interesse do leitor...]
                        </p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333;">Desenvolvimento</h2>
                        <p style="text-align: justify; line-height: 1.6;">
                            [Desenvolvimento do tema com argumentos, exemplos e evidências...]
                        </p>
                        
                        <h3 style="color: #555;">Subtópico 1</h3>
                        <p style="text-align: justify; line-height: 1.6;">
                            [Conteúdo do subtópico...]
                        </p>
                        
                        <h3 style="color: #555;">Subtópico 2</h3>
                        <p style="text-align: justify; line-height: 1.6;">
                            [Conteúdo do subtópico...]
                        </p>
                    </div>
                    
                    <div style="margin-bottom: 2rem;">
                        <h2 style="color: #333;">Conclusão</h2>
                        <p style="text-align: justify; line-height: 1.6;">
                            [Síntese das ideias principais e considerações finais...]
                        </p>
                    </div>
                    
                    <div style="border-top: 1px solid #ccc; padding-top: 1rem; font-size: 0.9rem; color: #666;">
                        <strong>Sobre o autor:</strong> [Breve biografia do autor...]
                    </div>
                </div>
            `
        };
        
        if (templates[templateType]) {
            this.editor.innerHTML = templates[templateType];
            this.currentDocument.name = `${templateType.charAt(0).toUpperCase() + templateType.slice(1)} - ${new Date().toLocaleDateString('pt-BR')}`;
            document.getElementById('documentName').value = this.currentDocument.name;
            this.updateStats();
            this.updatePreview();
            this.showNotification(`Modelo de ${templateType} carregado`, 'success');
        }
    }

    changeZoom(delta) {
        this.currentZoom = Math.max(50, Math.min(200, this.currentZoom + delta));
        this.editor.style.fontSize = `${14 * (this.currentZoom / 100)}px`;
        document.getElementById('zoomLevel').textContent = `${this.currentZoom}%`;
        
        if (this.currentView === 'preview' || this.currentView === 'split') {
            this.preview.style.fontSize = `${14 * (this.currentZoom / 100)}px`;
        }
    }

    setView(view) {
        this.currentView = view;
        
        document.querySelectorAll('.view-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-view="${view}"]`).classList.add('active');
        
        const editorWrapper = document.querySelector('.editor-wrapper');
        const previewWrapper = document.getElementById('previewWrapper');
        
        switch (view) {
            case 'edit':
                editorWrapper.style.display = 'flex';
                previewWrapper.style.display = 'none';
                break;
            case 'preview':
                editorWrapper.style.display = 'none';
                previewWrapper.style.display = 'block';
                this.updatePreview();
                break;
            case 'split':
                editorWrapper.style.display = 'flex';
                previewWrapper.style.display = 'block';
                this.updatePreview();
                break;
        }
    }

    updatePreview() {
        if (this.currentView === 'preview' || this.currentView === 'split') {
            this.preview.innerHTML = this.editor.innerHTML;
        }
    }

    updateStats() {
        const text = this.editor.innerText || this.editor.textContent;
        const words = text.trim().split(/\s+/).filter(word => word.length > 0).length;
        const chars = text.length;
        
        document.getElementById('wordCountDisplay').textContent = words;
        document.getElementById('charCountDisplay').textContent = chars;
        document.getElementById('documentStats').textContent = `${words} palavras, ${chars} caracteres`;
    }

    updateLastModified() {
        const now = new Date();
        this.currentDocument.lastModified = now;
        document.getElementById('lastModified').textContent = now.toLocaleString('pt-BR');
    }

    updateCursorPosition() {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const preCaretRange = range.cloneRange();
            preCaretRange.selectNodeContents(this.editor);
            preCaretRange.setEnd(range.endContainer, range.endOffset);
            
            const text = preCaretRange.toString();
            const lines = text.split('\n');
            const line = lines.length;
            const column = lines[lines.length - 1].length + 1;
            
            document.getElementById('cursorPosition').textContent = `Linha ${line}, Coluna ${column}`;
        }
    }

    updateClock() {
        const now = new Date();
        document.getElementById('currentTime').textContent = now.toLocaleTimeString('pt-BR');
    }

    updateDocumentName() {
        this.currentDocument.name = document.getElementById('documentName').value;
        this.markAsUnsaved();
    }

    addToRecentDocuments() {
        const recentDoc = {
            name: this.currentDocument.name,
            content: this.currentDocument.content,
            lastModified: this.currentDocument.lastModified || new Date(),
            id: Date.now()
        };
        
        this.recentDocuments = this.recentDocuments.filter(doc => doc.name !== recentDoc.name);
        this.recentDocuments.unshift(recentDoc);
        this.recentDocuments = this.recentDocuments.slice(0, 10);
        
        localStorage.setItem('recentDocuments', JSON.stringify(this.recentDocuments));
        this.renderRecentDocuments();
    }

    renderRecentDocuments() {
        const recentList = document.getElementById('recentList');
        
        if (this.recentDocuments.length === 0) {
            recentList.innerHTML = '<div class="empty-recent">Nenhum documento recente</div>';
            return;
        }
        
        recentList.innerHTML = this.recentDocuments.map(doc => `
            <div class="recent-item" onclick="textEditor.loadRecentDocument('${doc.id}')">
                <div class="recent-name">${doc.name}</div>
                <div class="recent-date">${new Date(doc.lastModified).toLocaleString('pt-BR')}</div>
            </div>
        `).join('');
    }

    loadRecentDocument(id) {
        const doc = this.recentDocuments.find(d => d.id == id);
        if (doc) {
            this.currentDocument = { ...doc };
            this.editor.innerHTML = doc.content;
            document.getElementById('documentName').value = doc.name;
            this.updateStats();
            this.updatePreview();
            this.markAsSaved();
            this.showNotification(`Documento "${doc.name}" carregado`, 'success');
        }
    }

    startAutoSave() {
        this.autoSaveInterval = setInterval(() => {
            if (this.hasUnsavedChanges()) {
                this.autoSave();
            }
        }, 30000); // Auto-save a cada 30 segundos
    }

    autoSave() {
        const autoSaveData = {
            name: this.currentDocument.name,
            content: this.editor.innerHTML,
            timestamp: new Date().toISOString()
        };
        
        localStorage.setItem('autoSave', JSON.stringify(autoSaveData));
        this.showNotification('Auto-salvamento realizado', 'info');
    }

    hasUnsavedChanges() {
        return this.editor.innerHTML !== this.currentDocument.content;
    }

    markAsUnsaved() {
        document.getElementById('saveStatus').textContent = 'Não salvo';
        document.getElementById('saveStatus').style.color = '#ff6b6b';
    }

    markAsSaved() {
        document.getElementById('saveStatus').textContent = 'Salvo';
        document.getElementById('saveStatus').style.color = '#4ecdc4';
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('editorTheme', newTheme);
        
        const themeBtn = document.querySelector('.btn-header[onclick="toggleTheme()"]');
        themeBtn.textContent = newTheme === 'dark' ? '☀️ Tema' : '🌙 Tema';
    }

    loadTheme() {
        const savedTheme = localStorage.getItem('editorTheme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        
        const themeBtn = document.querySelector('.btn-header[onclick="toggleTheme()"]');
        themeBtn.textContent = savedTheme === 'dark' ? '☀️ Tema' : '🌙 Tema';
    }

    closeModal(modalId) {
        document.getElementById(modalId).style.display = 'none';
    }

    showNotification(message, type = 'success') {
        const notification = document.getElementById('notification');
        notification.textContent = message;
        notification.className = `notification ${type}`;
        notification.classList.add('show');

        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }
}

const textEditor = new TextEditor();

// Funções globais para os event handlers
function execCommand(command, value) {
    textEditor.execCommand(command, value);
}

function changeFontFamily(font) {
    textEditor.changeFontFamily(font);
}

function changeFontSize(size) {
    textEditor.changeFontSize(size);
}

function changeTextColor(color) {
    textEditor.changeTextColor(color);
}

function changeBackgroundColor(color) {
    textEditor.changeBackgroundColor(color);
}

function insertTable() {
    textEditor.insertTable();
}

function createTable() {
    textEditor.createTable();
}

function insertLink() {
    textEditor.insertLink();
}

function insertImage() {
    textEditor.insertImage();
}

function handleImageInsert(event) {
    textEditor.handleImageInsert(event);
}

function insertDate() {
    textEditor.insertDate();
}

function findReplace() {
    textEditor.findReplace();
}

function findNext() {
    textEditor.findNext();
}

function replaceAll() {
    textEditor.replaceAll();
}

function wordCount() {
    textEditor.wordCount();
}

function newDocument() {
    textEditor.newDocument();
}

function openDocument() {
    textEditor.openDocument();
}

function handleFileOpen(event) {
    textEditor.handleFileOpen(event);
}

function saveDocument() {
    textEditor.saveDocument();
}

function exportDocument() {
    textEditor.exportDocument();
}

function loadTemplate(templateType) {
    textEditor.loadTemplate(templateType);
}

function changeZoom(delta) {
    textEditor.changeZoom(delta);
}

function setView(view) {
    textEditor.setView(view);
}

function updateDocumentName() {
    textEditor.updateDocumentName();
}

function toggleTheme() {
    textEditor.toggleTheme();
}

function closeModal(modalId) {
    textEditor.closeModal(modalId);
}

// Event listeners para fechar modais
window.onclick = function(event) {
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => {
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    });
}
