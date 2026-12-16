import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * 必填，而且不能只有空白。
 * 內建的 Validators.required 只擋空字串，'   ' 會被當成有填
 */
export function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}
