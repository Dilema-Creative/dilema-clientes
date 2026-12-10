$(function(){


	$('[data-toggle=scroll]').click(function(e){
		e.preventDefault();
		$('body,html').animate({scrollTop:$('#contacto').offset().top},1200);
	});


	$('#form_distribuitor').submit(function(e){
		e.preventDefault();		
		$(this).find('button').prop('disabled',true).html('Enviando...');
		var obj = get_form(this);
		obj.typeid = 2;		
		ajax('site/forms/contact',obj)
			.then(function(data){
				$('#form_distribuitor button').prop('disabled',false).html('Enviar');
				$('#form_distribuitor [name]').val('');
				if(typeof gtag==='function'){ gtag('event','conversion',{'send_to':'AW-18607454545/U5qRCOrqtMkdENHy3KhF'}); }
				Swal.fire({type:'success',html:data.message});
			});
	});

});