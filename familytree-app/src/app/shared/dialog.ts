import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';

/** A window over the page. It is open for as long as it is in the template. */
@Component({
    selector: 'ft-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
<dialog #d [class.wide]="wide()" aria-labelledby="dlgTitle" (cancel)="$event.preventDefault(); closed.emit()">
    <div class="dtop"><h2 id="dlgTitle">{{ heading() }}</h2><button type="button" class="x" aria-label="Close" (click)="closed.emit()">×</button></div>
    <ng-content />
</dialog>`,
})
export class Dialog implements AfterViewInit {
    readonly heading = input.required<string>();
    readonly wide = input(false);
    readonly closed = output<void>();
    private readonly d = viewChild.required<ElementRef<HTMLDialogElement>>('d');
    ngAfterViewInit(): void { this.d().nativeElement.showModal(); }
}
