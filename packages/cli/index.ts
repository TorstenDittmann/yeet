#!/usr/bin/env node

import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import chalk from "chalk";
import { defineCommand, runMain } from "citty";
import { config as loadDotEnv } from "dotenv";

const VERSION = "1.1.0";
const DEFAULT_SERVER_URL = "https://yeet.page";

loadDotEnv({ quiet: true });

function getServerUrl(): string {
	return (
		process.env.YEET_SERVER_URL || process.env.SERVER_URL || DEFAULT_SERVER_URL
	);
}

// Animation frames for loading spinner
const spinnerFrames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

// ASCII Art for publishing
const YEET_ASCII = `
    ╦ ╦╔═╗╔═╗╔╦╗
    ╚╦╝║╣ ║╣  ║ 
     ╩ ╚═╝╚═╝ ╩ 
   to the cloud...
`;

class LoadingSpinner {
	private interval: ReturnType<typeof setInterval> | null = null;
	private frameIndex = 0;
	private message: string;

	constructor(message: string) {
		this.message = message;
	}

	start() {
		if (!process.stdout.isTTY) return;
		process.stdout.write("\x1B[?25l"); // Hide cursor
		this.interval = setInterval(() => {
			const frame = spinnerFrames[this.frameIndex % spinnerFrames.length];
			process.stdout.write(`\r${frame} ${this.message}`);
			this.frameIndex++;
		}, 80);
	}

	stop() {
		if (this.interval) {
			clearInterval(this.interval);
			this.interval = null;
		}
		if (!process.stdout.isTTY) return;
		process.stdout.write("\r\x1B[K"); // Clear line
		process.stdout.write("\x1B[?25h"); // Show cursor
	}

	success(message: string) {
		this.stop();
		console.log(chalk.green(`✅ ${message}`));
	}

	error(message: string) {
		this.stop();
		console.log(chalk.red(`❌ ${message}`));
	}
}

async function getAllFiles(dir: string): Promise<string[]> {
	const files: string[] = [];

	async function walk(currentDir: string) {
		const entries = await readdir(currentDir);

		for (const entry of entries) {
			const fullPath = join(currentDir, entry);
			const stats = await stat(fullPath);

			if (stats.isDirectory()) {
				await walk(fullPath);
			} else if (!shouldSkipFile(entry)) {
				files.push(fullPath);
			}
		}
	}

	await walk(dir);
	return files;
}

function shouldSkipFile(name: string): boolean {
	const lower = name.toLowerCase();
	return (
		lower === ".ds_store" ||
		lower === "thumbs.db" ||
		lower === ".env" ||
		lower.startsWith(".env.")
	);
}

function formatFileSize(bytes: number): string {
	const sizes = ["B", "KB", "MB", "GB"];
	if (bytes === 0) return "0 B";
	const i = Math.floor(Math.log(bytes) / Math.log(1024));
	return `${(bytes / 1024 ** i).toFixed(1)} ${sizes[i]}`;
}

async function calculateTotalSize(files: string[]): Promise<number> {
	let totalSize = 0;
	for (const filePath of files) {
		const stats = await stat(filePath);
		totalSize += stats.size;
	}
	return totalSize;
}

interface PublishResponse {
	url: string;
	domain: string;
	total_files: number;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : "Unknown error";
}

async function buildForm(
	files: string[],
	sourcePath: string,
): Promise<FormData> {
	const formData = new FormData();

	for (const filePath of files) {
		const bytes = await readFile(filePath);

		formData.append(
			"files",
			new File([bytes], relative(sourcePath, filePath), {
				type: "application/octet-stream",
			}),
		);
	}

	return formData;
}

async function upload(
	formData: FormData,
	serverUrl: string,
): Promise<PublishResponse> {
	const response = await fetch(`${serverUrl}/publish`, {
		method: "POST",
		body: formData,
	});
	const body = await response.text();

	let result: PublishResponse & { error?: string };
	try {
		result = JSON.parse(body);
	} catch {
		throw new Error(
			`Server returned invalid response (status ${response.status}): ${body.slice(0, 200)}`,
		);
	}

	if (!response.ok) {
		throw new Error(
			`${result.error || "Unknown error"} (status ${response.status})`,
		);
	}

	return result;
}

async function publishSite(
	sourcePath: string,
	serverUrl: string,
): Promise<{ totalSize: number } & PublishResponse> {
	const scanSpinner = new LoadingSpinner(chalk.blue("Scanning files..."));
	const prepSpinner = new LoadingSpinner(chalk.blue("📦 Preparing files..."));
	const uploadSpinner = new LoadingSpinner(chalk.cyan("Uploading files..."));

	try {
		scanSpinner.start();
		const files = await getAllFiles(sourcePath);
		const totalSize = await calculateTotalSize(files);

		if (files.length === 0) {
			throw new Error("No files found to publish");
		}

		scanSpinner.success("Files scanned successfully");
		console.log(chalk.magenta(YEET_ASCII));

		prepSpinner.start();
		const formData = await buildForm(files, sourcePath);
		prepSpinner.success(`Prepared ${files.length} files for upload`);

		console.log();
		uploadSpinner.start();
		const result = await upload(formData, serverUrl);
		uploadSpinner.success("Files uploaded successfully!");

		return { ...result, totalSize };
	} catch (error) {
		for (const spinner of [scanSpinner, prepSpinner, uploadSpinner]) {
			spinner.stop();
		}
		console.error(chalk.red(`❌ Publishing failed: ${errorMessage(error)}`));

		if (error instanceof TypeError && error.message.includes("fetch")) {
			console.error(
				chalk.yellow(`💡 Hint: Make sure ${serverUrl} is reachable`),
			);
		}

		process.exit(1);
	}
}

// For scripts and AI agents: exactly one line of JSON on stdout.
async function publishJson(
	sourcePath: string,
	serverUrl: string,
): Promise<void> {
	try {
		if (!existsSync(sourcePath) || !(await stat(sourcePath)).isDirectory()) {
			throw new Error(`Not a directory: ${sourcePath}`);
		}

		const files = await getAllFiles(sourcePath);
		if (files.length === 0) {
			throw new Error("No files found to publish");
		}

		const { url, domain, total_files } = await upload(
			await buildForm(files, sourcePath),
			serverUrl,
		);
		const total_size = await calculateTotalSize(files);

		console.log(JSON.stringify({ url, domain, total_files, total_size }));
	} catch (error) {
		console.log(JSON.stringify({ error: errorMessage(error) }));
		process.exitCode = 1;
	}
}

const main = defineCommand({
	meta: {
		name: "yeet",
		description:
			"Publish static sites instantly ⚡\n\nConfiguration:\n  Create a .env file to set YEET_SERVER_URL or SERVER_URL",
		version: VERSION,
	},
	args: {
		directory: {
			type: "positional",
			description: "Directory to publish (defaults to current directory)",
			required: false,
		},
		server: {
			type: "string",
			alias: "s",
			description:
				"Server URL to publish to (can be set via YEET_SERVER_URL env var)",
			default: undefined,
		},
		json: {
			type: "boolean",
			description: "Print one line of JSON instead of progress output",
			default: false,
		},
	},
	async run({ args }) {
		const targetDir = args.directory || process.cwd();
		const sourcePath = resolve(targetDir);
		const serverUrl = args.server || getServerUrl();

		if (args.json) {
			return publishJson(sourcePath, serverUrl);
		}

		// Validate source directory exists
		if (!existsSync(sourcePath)) {
			console.error(chalk.red(`❌ Directory does not exist: ${sourcePath}`));
			process.exit(1);
		}

		const stats = await stat(sourcePath);
		if (!stats.isDirectory()) {
			console.error(chalk.red(`❌ Path is not a directory: ${sourcePath}`));
			process.exit(1);
		}

		const result = await publishSite(sourcePath, serverUrl);

		// Step 5: Show deployment summary
		console.log(chalk.blue("📊 Deployment Summary:"));
		console.log(chalk.green(`   🌐 Site URL: ${chalk.bold(result.url)}`));
		console.log(chalk.cyan(`   🏷️  Domain: ${result.domain}`));
		console.log(chalk.yellow(`   📁 Files: ${result.total_files}`));
		console.log(chalk.gray(`   💾 Size: ${formatFileSize(result.totalSize)}`));

		console.log();
		console.log(chalk.green("🚀 Your site is now live and ready to share!"));
	},
});

runMain(main);
