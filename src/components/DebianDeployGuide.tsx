import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  title: string;
  code: string;
}

function CodeBlock({ title, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable on insecure HTTP origins
    }
  };

  return (
    <div className="rounded-xl border border-[#D1DCD8] bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#E4EBE8] bg-[#F8FAF9] px-4 py-2.5">
        <span className="text-xs font-semibold text-[#0E1D1B]">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs font-mono text-[#0E1D1B] leading-relaxed bg-[#FCFCFC]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function DebianDeployGuide() {
  const installCmd = `sudo apt update && sudo apt install -y curl git build-essential
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v`;

  const buildCmd = `cd /opt/trilhaclima
npm ci
cp .env.example .env
# Edite o .env e preencha GEMINI_API_KEY
nano .env
npm run build`;

  const envSample = `PORT=3000
NODE_ENV=production
GEMINI_API_KEY=sua_chave_gemini_aqui`;

  const systemdUnit = `[Unit]
Description=TrilhaClima - Clima e Rotas MTB
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/trilhaclima
EnvironmentFile=/opt/trilhaclima/.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/node /opt/trilhaclima/dist/server.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target`;

  const enableCmd = `sudo systemctl daemon-reload
sudo systemctl enable --now trilhaclima
sudo systemctl status trilhaclima`;

  const nginxConf = `server {
    listen 80;
    server_name clima.seudominio.local;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0E1D1B]">
          Como hospedar no seu servidor Debian
        </h2>
        <p className="text-sm text-[#4C615D] mt-1 max-w-2xl">
          Esta página já foi estruturada para rodar de forma independente em Debian 12 ou 13. Os dados de clima (ECMWF, GFS, ICON), mapas topográficos (OpenTopoMap) e cidades vizinhas não exigem nenhuma chave paga.
        </p>
      </div>

      <div className="space-y-5">
        <CodeBlock title="01. Instalar Node.js 22 no Debian" code={installCmd} />
        <CodeBlock title="02. Instalar dependências e compilar o projeto" code={buildCmd} />
        <CodeBlock title="03. Arquivo /opt/trilhaclima/.env" code={envSample} />
        <CodeBlock title="04. Serviço automático /etc/systemd/system/trilhaclima.service" code={systemdUnit} />
        <CodeBlock title="05. Ativar no boot e acompanhar" code={enableCmd} />
        <CodeBlock title="06. Proxy reverso opcional com Nginx" code={nginxConf} />
      </div>

      <div className="rounded-xl border border-[#D1DCD8] bg-white p-5 text-sm text-[#354C48] space-y-2">
        <p className="font-semibold text-[#0E1D1B]">Resumo de portas e requisitos</p>
        <p>
          O servidor escuta na porta <span className="font-mono text-[#0E1D1B]">3000</span>, usa cache em memória para reduzir requisições repetidas às operadoras climáticas e mantém a chave da IA exclusivamente no backend. Caso prefira acesso seguro pela internet, utilize <span className="font-mono text-[#0E1D1B]">certbot</span> com Nginx ou túnel Cloudflare/WireGuard.
        </p>
      </div>
    </div>
  );
}
