import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RecipeCard } from './recipe-card';
import { Session } from './session';

@Component({
  selector: 'app-root',
  imports: [RecipeCard],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly session = inject(Session);
  protected readonly dragging = signal(false);
  protected readonly started = computed(
    () => this.session.editing() || this.session.photo() !== null || this.session.busy() !== null,
  );
  private readonly addInput = viewChild<ElementRef<HTMLInputElement>>('addInput');

  constructor() {
    void this.session.connect();
  }

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // Lets the same file be chosen again.
    if (file) void this.session.useFile(file);
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) void this.session.useFile(file);
  }

  protected dragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    this.session.add(input.value);
    input.value = '';
  }

  protected remove(name: string): void {
    this.session.remove(name);
    this.addInput()?.nativeElement.focus(); // The button that had focus is gone.
  }
}
